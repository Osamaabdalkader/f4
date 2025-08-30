import { database, ref, onValue, update, push, serverTimestamp } from './firebase.js';
import { auth, onAuthStateChanged } from './firebase.js';
import { formatDate, redirectIfNotLoggedIn, redirectIfNotAdmin } from './app.js';

// متغيرات النظام
let currentOrders = [];
let currentOrder = null;
let ordersListener = null;
let adminUsers = [];

// تحميل الطلبات
export function loadOrders(filter = 'all') {
    redirectIfNotAdmin();
    
    const ordersContainer = document.getElementById('orders-container');
    if (!ordersContainer) return;
    
    const ordersRef = ref(database, 'orders');
    
    // إزالة المستمع السابق إذا كان موجوداً
    if (ordersListener) {
        ordersListener();
    }
    
    ordersListener = onValue(ordersRef, (snapshot) => {
        ordersContainer.innerHTML = '';
        currentOrders = [];
        
        if (snapshot.exists()) {
            const orders = snapshot.val();
            const postsMap = new Map(); // تجميع الطلبات حسب المنشور
            
            // تحويل الطلبات إلى مصفوفة وتجميعها حسب المنشور
            Object.keys(orders).forEach(orderId => {
                const order = {
                    id: orderId,
                    ...orders[orderId]
                };
                
                // تطبيق الفلتر
                if (filter === 'all' || order.status === filter) {
                    if (!postsMap.has(order.postId)) {
                        postsMap.set(order.postId, {
                            postId: order.postId,
                            postTitle: order.postTitle,
                            postPrice: order.postPrice,
                            postImage: order.postImage,
                            orders: [],
                            createdAt: order.createdAt
                        });
                    }
                    
                    const postData = postsMap.get(order.postId);
                    postData.orders.push(order);
                    
                    // تحديث الوقت لأحدث طلب
                    if (!postData.createdAt || order.createdAt > postData.createdAt) {
                        postData.createdAt = order.createdAt;
                    }
                }
            });
            
            // تحويل Map إلى مصفوفة وترتيبها حسب الأحدث
            const postsArray = Array.from(postsMap.values());
            postsArray.sort((a, b) => b.createdAt - a.createdAt);
            
            // عرض الطلبات المجمعة
            if (postsArray.length > 0) {
                postsArray.forEach(postData => {
                    createPostOrderItem(postData, ordersContainer);
                });
            } else {
                ordersContainer.innerHTML = '<p class="no-orders">لا توجد طلبات</p>';
            }
        } else {
            ordersContainer.innerHTML = '<p class="no-orders">لا توجد طلبات</p>';
        }
    });
}

// إنشاء عنصر طلب مجمع حسب المنشور
function createPostOrderItem(postData, container) {
    const orderElement = document.createElement('div');
    orderElement.className = 'order-item';
    orderElement.dataset.postId = postData.postId;
    
    // حساب عدد الطلبات والحالات
    const pendingCount = postData.orders.filter(o => o.status === 'pending').length;
    const approvedCount = postData.orders.filter(o => o.status === 'approved').length;
    const rejectedCount = postData.orders.filter(o => o.status === 'rejected').length;
    
    orderElement.innerHTML = `
        <div class="order-header">
            <h3 class="order-title">${postData.postTitle}</h3>
            <span class="order-count">${postData.orders.length} طلب</span>
        </div>
        <div class="order-meta">
            <span class="order-price">${postData.postPrice}</span>
            <div class="order-statuses">
                ${pendingCount > 0 ? `<span class="status-badge status-pending">${pendingCount}</span>` : ''}
                ${approvedCount > 0 ? `<span class="status-badge status-approved">${approvedCount}</span>` : ''}
                ${rejectedCount > 0 ? `<span class="status-badge status-rejected">${rejectedCount}</span>` : ''}
            </div>
        </div>
    `;
    
    orderElement.addEventListener('click', () => {
        showPostOrders(postData);
    });
    
    container.appendChild(orderElement);
}

// عرض طلبات منشور معين
function showPostOrders(postData) {
    // حفظ طلبات المنشور الحالي
    window.currentPostOrders = postData;
    
    const ordersContainer = document.getElementById('orders-container');
    if (!ordersContainer) return;
    
    // إنشاء محتوى عرض الطلبات
    ordersContainer.innerHTML = '';
    
    // إضافة زر العودة
    const backButton = document.createElement('button');
    backButton.className = 'btn back-btn';
    backButton.innerHTML = '<i class="fas fa-arrow-right"></i> العودة';
    backButton.addEventListener('click', () => {
        const activeFilter = document.querySelector('.filter-btn.active');
        loadOrders(activeFilter ? activeFilter.dataset.filter : 'all');
    });
    ordersContainer.appendChild(backButton);
    
    // عرض عنوان المنشور
    const postHeader = document.createElement('div');
    postHeader.className = 'post-orders-header';
    postHeader.innerHTML = `
        <h3>طلبات المنشور: ${postData.postTitle}</h3>
        <p>إجمالي الطلبات: ${postData.orders.length}</p>
    `;
    ordersContainer.appendChild(postHeader);
    
    // عرض الطلبات الفردية
    if (postData.orders.length > 0) {
        // ترتيب الطلبات حسب الأحدث
        postData.orders.sort((a, b) => b.createdAt - a.createdAt);
        
        postData.orders.forEach(order => {
            createIndividualOrderItem(order, ordersContainer);
        });
    } else {
        ordersContainer.innerHTML += '<p class="no-orders">لا توجد طلبات لهذا المنشور</p>';
    }
}

// إنشاء عنصر طلب فردي
function createIndividualOrderItem(order, container) {
    const orderElement = document.createElement('div');
    orderElement.className = 'order-item individual-order';
    orderElement.dataset.orderId = order.id;
    
    // تنسيق حالة الطلب
    let statusClass = 'status-pending';
    let statusText = 'قيد الانتظار';
    
    if (order.status === 'approved') {
        statusClass = 'status-approved';
        statusText = 'مقبول';
    } else if (order.status === 'rejected') {
        statusClass = 'status-rejected';
        statusText = 'مرفوض';
    }
    
    orderElement.innerHTML = `
        <div class="order-header">
            <h3 class="order-title">طلب من مستخدم</h3>
            <span class="order-status ${statusClass}">${statusText}</span>
        </div>
        <div class="order-meta">
            <span class="order-date">${formatDate(order.createdAt)}</span>
        </div>
    `;
    
    orderElement.addEventListener('click', () => {
        showOrderDetail(order);
    });
    
    container.appendChild(orderElement);
}

// عرض تفاصيل الطلب
export async function showOrderDetail(order) {
    currentOrder = order;
    
    const orderDetailContent = document.getElementById('order-detail-content');
    if (!orderDetailContent) return;
    
    // جلب بيانات المشتري والبائع
    const buyerRef = ref(database, 'users/' + order.buyerId);
    const sellerRef = ref(database, 'users/' + order.sellerId);
    
    const [buyerSnapshot, sellerSnapshot] = await Promise.all([
        new Promise(resolve => onValue(buyerRef, resolve, { onlyOnce: true })),
        new Promise(resolve => onValue(sellerRef, resolve, { onlyOnce: true }))
    ]);
    
    const buyerData = buyerSnapshot.exists() ? buyerSnapshot.val() : { name: 'غير معروف', phone: 'غير معروف' };
    const sellerData = sellerSnapshot.exists() ? sellerSnapshot.val() : { name: 'غير معروف', phone: 'غير معروف' };
    
    // تنسيق حالة الطلب
    let statusClass = 'status-pending';
    let statusText = 'قيد الانتظار';
    
    if (order.status === 'approved') {
        statusClass = 'status-approved';
        statusText = 'مقبول';
    } else if (order.status === 'rejected') {
        statusClass = 'status-rejected';
        statusText = 'مرفوض';
    }
    
    // إنشاء محتوى تفاصيل الطلب
    orderDetailContent.innerHTML = `
        <div class="order-detail-section">
            <h3>معلومات الطلب</h3>
            <div class="order-detail-item">
                <span class="order-detail-label">المنتج:</span>
                <span class="order-detail-value">${order.postTitle}</span>
            </div>
            <div class="order-detail-item">
                <span class="order-detail-label">السعر:</span>
                <span class="order-detail-value">${order.postPrice}</span>
            </div>
            <div class="order-detail-item">
                <span class="order-detail-label">الحالة:</span>
                <span class="order-detail-value ${statusClass}">${statusText}</span>
            </div>
            <div class="order-detail-item">
                <span class="order-detail-label">تاريخ الطلب:</span>
                <span class="order-detail-value">${formatDate(order.createdAt)}</span>
            </div>
        </div>
        
        <div class="order-detail-section">
            <h3>معلومات المشتري</h3>
            <div class="order-detail-item">
                <span class="order-detail-label">الاسم:</span>
                <span class="order-detail-value">${buyerData.name}</span>
            </div>
            <div class="order-detail-item">
                <span class="order-detail-label">الهاتف:</span>
                <span class="order-detail-value">${buyerData.phone}</span>
            </div>
        </div>
        
        <div class="order-detail-section">
            <h3>معلومات البائع</h3>
            <div class="order-detail-item">
                <span class="order-detail-label">الاسم:</span>
                <span class="order-detail-value">${sellerData.name}</span>
            </div>
            <div class="order-detail-item">
                <span class="order-detail-label">الهاتف:</span>
                <span class="order-detail-value">${sellerData.phone}</span>
            </div>
        </div>
    `;
    
    // إظهار/إخفاء أزرار الحالة حسب الحالة الحالية
    const approveOrderBtn = document.getElementById('approve-order-btn');
    const rejectOrderBtn = document.getElementById('reject-order-btn');
    
    if (approveOrderBtn && rejectOrderBtn) {
        if (order.status === 'pending') {
            approveOrderBtn.style.display = 'block';
            rejectOrderBtn.style.display = 'block';
        } else {
            approveOrderBtn.style.display = 'none';
            rejectOrderBtn.style.display = 'none';
        }
    }
    
    // الانتقال إلى صفحة تفاصيل الطلب
    window.location.href = 'order-detail.html';
}

// إعداد أزرار الطلبات
export function setupOrderActions() {
    const approveOrderBtn = document.getElementById('approve-order-btn');
    const rejectOrderBtn = document.getElementById('reject-order-btn');
    const chatWithBuyerBtn = document.getElementById('chat-with-buyer-btn');
    const chatWithSellerBtn = document.getElementById('chat-with-seller-btn');
    
    if (approveOrderBtn) {
        approveOrderBtn.addEventListener('click', async () => {
            if (!currentOrder) return;
            
            try {
                await update(ref(database, 'orders/' + currentOrder.id), {
                    status: 'approved'
                });
                alert('تم قبول الطلب بنجاح');
                window.location.href = 'admin.html';
            } catch (error) {
                console.error('Error approving order: ', error);
                alert('حدث خطأ أثناء قبول الطلب');
            }
        });
    }
    
    if (rejectOrderBtn) {
        rejectOrderBtn.addEventListener('click', async () => {
            if (!currentOrder) return;
            
            try {
                await update(ref(database, 'orders/' + currentOrder.id), {
                    status: 'rejected'
                });
                alert('تم رفض الطلب بنجاح');
                window.location.href = 'admin.html';
            } catch (error) {
                console.error('Error rejecting order: ', error);
                alert('حدث خطأ أثناء رفض الطلب');
            }
        });
    }
    
    if (chatWithBuyerBtn) {
        chatWithBuyerBtn.addEventListener('click', () => {
            if (!currentOrder) return;
            
            // البحث عن بيانات المشتري
            const buyerRef = ref(database, 'users/' + currentOrder.buyerId);
            onValue(buyerRef, (snapshot) => {
                if (snapshot.exists()) {
                    const buyerData = snapshot.val();
                    buyerData.id = currentOrder.buyerId;
                    
                    // حفظ بيانات المشتري في localStorage للوصول إليها في صفحة الرسائل
                    localStorage.setItem('chatUser', JSON.stringify(buyerData));
                    localStorage.setItem('autoMessage', `مرحباً، هذا رد على طلبك للمنتج: ${currentOrder.postTitle}`);
                    
                    // الانتقال إلى صفحة الرسائل
                    window.location.href = 'messages.html';
                }
            }, { onlyOnce: true });
        });
    }
    
    if (chatWithSellerBtn) {
        chatWithSellerBtn.addEventListener('click', () => {
            if (!currentOrder) return;
            
            // البحث عن بيانات البائع
            const sellerRef = ref(database, 'users/' + currentOrder.sellerId);
            onValue(sellerRef, (snapshot) => {
                if (snapshot.exists()) {
                    const sellerData = snapshot.val();
                    sellerData.id = currentOrder.sellerId;
                    
                    // حفظ بيانات البائع في localStorage للوصول إليها في صفحة الرسائل
                    localStorage.setItem('chatUser', JSON.stringify(sellerData));
                    localStorage.setItem('autoMessage', `مرحباً، هناك طلب جديد على منتجك: ${currentOrder.postTitle}`);
                    
                    // الانتقال إلى صفحة الرسائل
                    window.location.href = 'messages.html';
                }
            }, { onlyOnce: true });
        });
    }
}

// إعداد فلاتر الطلبات
export function setupOrderFilters() {
    const filterBtns = document.querySelectorAll('.filter-btn');
    
    filterBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            filterBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            loadOrders(btn.dataset.filter);
        });
    });
}

// تحميل تفاصيل الطلب من localStorage
export function loadOrderFromStorage() {
    const orderDetailContent = document.getElementById('order-detail-content');
    if (!orderDetailContent) return;
    
    const orderData = localStorage.getItem('currentOrder');
    if (!orderData) {
        orderDetailContent.innerHTML = '<p>لا توجد بيانات الطلب</p>';
        return;
    }
    
    const order = JSON.parse(orderData);
    showOrderDetail(order);
}

// حفظ تفاصيل الطلب في localStorage
export function saveOrderToStorage(order) {
    localStorage.setItem('currentOrder', JSON.stringify(order));
}te.toLocaleTimeString('ar-EG', {
            hour: '2-digit',
            minute: '2-digit'
        });
    } else {
        return date.toLocaleDateString('ar-EG', {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    }
}