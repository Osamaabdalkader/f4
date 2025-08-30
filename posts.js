import { database, ref, onValue, push, serverTimestamp, storage, storageRef, uploadBytesResumable, getDownloadURL } from './firebase.js';
import { auth, onAuthStateChanged } from './firebase.js';
import { formatDate, redirectIfNotLoggedIn } from './app.js';

// تحميل المنشورات
export function loadPosts() {
    const postsContainer = document.getElementById('posts-container');
    if (!postsContainer) return;
    
    const postsRef = ref(database, 'posts');
    onValue(postsRef, (snapshot) => {
        postsContainer.innerHTML = '';
        
        if (snapshot.exists()) {
            const posts = snapshot.val();
            Object.keys(posts).reverse().forEach(postId => {
                const post = {
                    id: postId,
                    ...posts[postId]
                };
                createPostCard(post, postsContainer);
            });
        } else {
            postsContainer.innerHTML = '<p class="no-posts">لا توجد منشورات بعد. كن أول من ينشر!</p>';
        }
    });
}

// إنشاء بطاقة منشور
export function createPostCard(post, container) {
    const postCard = document.createElement('div');
    postCard.className = 'post-card';
    
    // إذا كان هناك صورة، نعرضها. وإلا نعرض أيقونة افتراضية.
    const imageContent = post.imageUrl 
        ? `<div class="post-image"><img src="${post.imageUrl}" alt="${post.title}"></div>`
        : `<div class="post-image"><i class="fas fa-image fa-3x"></i></div>`;
    
    postCard.innerHTML = `
        ${imageContent}
        <div class="post-content">
            <h3 class="post-title">${post.title}</h3>
            <p class="post-description">${post.description}</p>
            <div class="post-meta">
                ${post.price ? `<div class="post-price">${post.price}</div>` : ''}
                <div class="post-location"><i class="fas fa-map-marker-alt"></i> ${post.location}</div>
            </div>
            <div class="post-author">
                <i class="fas fa-user"></i> ${post.authorName}
                <span class="post-phone">${post.phone}</span>
            </div>
        </div>
    `;
    
    // إضافة حدث النقر لعرض التفاصيل
    postCard.addEventListener('click', () => {
        window.location.href = `post-detail.html?id=${post.id}`;
    });
    
    container.appendChild(postCard);
}

// نشر منشور جديد
export function setupPublishPost() {
    const publishBtn = document.getElementById('publish-btn');
    if (!publishBtn) return;
    
    publishBtn.addEventListener('click', async e => {
        e.preventDefault();
        
        const user = auth.currentUser;
        if (!user) {
            window.location.href = 'auth.html';
            return;
        }
        
        const title = document.getElementById('post-title').value;
        const description = document.getElementById('post-description').value;
        const price = document.getElementById('post-price').value;
        const location = document.getElementById('post-location').value;
        const phone = document.getElementById('post-phone').value;
        const imageFile = document.getElementById('post-image').files[0];
        
        if (!title || !description || !location || !phone) {
            alert('يرجى ملء جميع الحقول المطلوبة');
            return;
        }
        
        try {
            // إظهار شاشة التحميل
            const loadingOverlay = document.getElementById('loading-overlay');
            const uploadProgress = document.getElementById('upload-progress');
            if (loadingOverlay) loadingOverlay.classList.remove('hidden');
            if (uploadProgress) uploadProgress.style.width = '0%';
            
            let imageUrl = null;
            if (imageFile) {
                // استخدام uploadBytesResumable لتتبع التقدم
                const fileRef = storageRef(storage, 'post_images/' + Date.now() + '_' + imageFile.name);
                const uploadTask = uploadBytesResumable(fileRef, imageFile);
                
                // انتظار اكتمال الرفع مع تحديث شريط التقدم
                await new Promise((resolve, reject) => {
                    uploadTask.on('state_changed',
                        (snapshot) => {
                            // تحديث شريط التقدم
                            const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
                            if (uploadProgress) uploadProgress.style.width = progress + '%';
                        },
                        (error) => {
                            reject(error);
                        },
                        () => {
                            // الرفع اكتمل بنجاح
                            resolve();
                        }
                    );
                });
                
                // الحصول على رابط التحميل بعد اكتمال الرفع
                imageUrl = await getDownloadURL(uploadTask.snapshot.ref);
            }
            
            // الحصول على بيانات المستخدم
            const userRef = ref(database, 'users/' + user.uid);
            const userSnapshot = await new Promise((resolve) => {
                onValue(userRef, (snapshot) => resolve(snapshot), { onlyOnce: true });
            });
            
            if (!userSnapshot.exists()) {
                throw new Error('بيانات المستخدم غير موجودة');
            }
            
            const userData = userSnapshot.val();
            
            // إنشاء كائن المنشور
            const postData = {
                title: title,
                description: description,
                price: price || '',
                location: location,
                phone: phone,
                authorId: user.uid,
                authorName: userData.name,
                authorPhone: userData.phone,
                timestamp: serverTimestamp(),
                imageUrl: imageUrl || ''
            };
            
            // حفظ المنشور في قاعدة البيانات
            await push(ref(database, 'posts'), postData);
            
            // إخفاء شاشة التحميل وإظهار الرسالة
            if (loadingOverlay) loadingOverlay.classList.add('hidden');
            alert('تم نشر المنشور بنجاح!');
            resetAddPostForm();
            window.location.href = 'index.html';
        } 
        catch (error) {
            console.error('Error adding post: ', error);
            const loadingOverlay = document.getElementById('loading-overlay');
            if (loadingOverlay) loadingOverlay.classList.add('hidden');
            alert('حدث خطأ أثناء نشر المنشور: ' + error.message);
        }
    });
}

// إعادة تعيين نموذج إضافة المنشور
export function resetAddPostForm() {
    document.getElementById('post-title').value = '';
    document.getElementById('post-description').value = '';
    document.getElementById('post-price').value = '';
    document.getElementById('post-location').value = '';
    document.getElementById('post-phone').value = '';
    document.getElementById('post-image').value = '';
    const imageName = document.getElementById('image-name');
    if (imageName) imageName.textContent = 'لم يتم اختيار صورة';
    const imagePreview = document.getElementById('image-preview');
    if (imagePreview) imagePreview.classList.add('hidden');
}

// إعداد رفع الصور
export function setupImageUpload() {
    const postImageInput = document.getElementById('post-image');
    const chooseImageBtn = document.getElementById('choose-image-btn');
    const cameraBtn = document.getElementById('camera-btn');
    const imageName = document.getElementById('image-name');
    const imagePreview = document.getElementById('image-preview');
    const previewImg = document.getElementById('preview-img');
    const removeImageBtn = document.getElementById('remove-image-btn');
    
    if (chooseImageBtn) {
        chooseImageBtn.addEventListener('click', () => {
            if (postImageInput) postImageInput.click();
        });
    }
    
    if (cameraBtn) {
        cameraBtn.addEventListener('click', () => {
            if (postImageInput) {
                postImageInput.setAttribute('capture', 'environment');
                postImageInput.click();
            }
        });
    }
    
    if (postImageInput) {
        postImageInput.addEventListener('change', function() {
            if (this.files && this.files[0]) {
                const file = this.files[0];
                if (imageName) imageName.textContent = file.name;
                
                const reader = new FileReader();
                reader.onload = function(e) {
                    if (previewImg) previewImg.src = e.target.result;
                    if (imagePreview) imagePreview.classList.remove('hidden');
                }
                reader.readAsDataURL(file);
            }
        });
    }
    
    if (removeImageBtn) {
        removeImageBtn.addEventListener('click', () => {
            if (postImageInput) postImageInput.value = '';
            if (imageName) imageName.textContent = 'لم يتم اختيار صورة';
            if (imagePreview) imagePreview.classList.add('hidden');
        });
    }
}

// تحميل تفاصيل المنشور
export function loadPostDetail() {
    const urlParams = new URLSearchParams(window.location.search);
    const postId = urlParams.get('id');
    const postDetailContent = document.getElementById('post-detail-content');
    
    if (!postId || !postDetailContent) return;
    
    const postRef = ref(database, 'posts/' + postId);
    onValue(postRef, (snapshot) => {
        if (snapshot.exists()) {
            const post = snapshot.val();
            
            // إنشاء محتوى تفاصيل المنشور
            postDetailContent.innerHTML = `
                ${post.imageUrl ? 
                    `<img src="${post.imageUrl}" alt="${post.title}" class="post-detail-image">` : 
                    `<div class="post-detail-image" style="display: flex; align-items: center; justify-content: center; background: var(--light-gray);">
                        <i class="fas fa-image fa-3x" style="color: var(--gray-color);"></i>
                    </div>`
                }
                
                <h2 class="post-detail-title">${post.title}</h2>
                
                <p class="post-detail-description">${post.description}</p>
                
                <div class="post-detail-meta">
                    ${post.price ? `
                        <div class="meta-item">
                            <i class="fas fa-tag"></i>
                            <span>السعر: ${post.price}</span>
                        </div>
                    ` : ''}
                    
                    <div class="meta-item">
                        <i class="fas fa-map-marker-alt"></i>
                        <span>الموقع: ${post.location}</span>
                    </div>
                    
                    <div class="meta-item">
                        <i class="fas fa-phone"></i>
                        <span>رقم الهاتف: ${post.phone}</span>
                    </div>
                </div>
                
                <div class="post-detail-author">
                    <div class="author-avatar">
                        <i class="fas fa-user"></i>
                    </div>
                    <div class="author-info">
                        <div class="author-name">${post.authorName}</div>
                        <div class="author-contact">${post.authorPhone}</div>
                    </div>
                </div>
            `;
        } else {
            postDetailContent.innerHTML = '<p>المنشور غير موجود</p>';
        }
    }, { onlyOnce: true });
}

// إعداد زر الشراء
export function setupBuyNowButton() {
    const buyNowBtn = document.getElementById('buy-now-btn');
    if (!buyNowBtn) return;
    
    buyNowBtn.addEventListener('click', () => {
        redirectIfNotLoggedIn();
        
        const urlParams = new URLSearchParams(window.location.search);
        const postId = urlParams.get('id');
        
        if (postId) {
            window.location.href = `messages.html?postId=${postId}`;
        } else {
            window.location.href = 'messages.html';
        }
    });
}