import { auth, database, ref, onValue, signOut } from './firebase.js';
import { redirectIfNotLoggedIn } from './app.js';

// تحميل معلومات الملف الشخصي
export function loadProfile() {
    redirectIfNotLoggedIn();
    
    const user = auth.currentUser;
    if (!user) return;
    
    const userInfo = document.getElementById('user-info');
    if (!userInfo) return;
    
    const userRef = ref(database, 'users/' + user.uid);
    onValue(userRef, (snapshot) => {
        if (snapshot.exists()) {
            const userData = snapshot.val();
            userInfo.innerHTML = `
                <div class="user-detail">
                    <i class="fas fa-user"></i>
                    <span>${userData.name}</span>
                </div>
                <div class="user-detail">
                    <i class="fas fa-envelope"></i>
                    <span>${userData.email}</span>
                </div>
                <div class="user-detail">
                    <i class="fas fa-phone"></i>
                    <span>${userData.phone}</span>
                </div>
                <div class="user-detail">
                    <i class="fas fa-map-marker-alt"></i>
                    <span>${userData.address}</span>
                </div>
            `;
        } else {
            userInfo.innerHTML = '<p>لا توجد بيانات للمستخدم</p>';
        }
    }, { onlyOnce: true });
}

// إعداد تسجيل الخروج
export function setupLogout() {
    const logoutBtn = document.getElementById('logout-btn');
    if (!logoutBtn) return;
    
    logoutBtn.addEventListener('click', () => {
        signOut(auth).then(() => {
            window.location.href = 'index.html';
        });
    });
}serEmail.textContent = userData.email;
                userPhone.textContent = userData.phone;
                userAddress.textContent = userData.address;
                
                // إظهار عناصر الإدارة إذا كان المستخدم مشرفاً
                if (userData.isAdmin) {
                    adminOnlyElements.forEach(el => {
                        el.style.display = 'block';
                    });
                }
            }
        });
    } else {
        // إذا لم يكن المستخدم مسجل الدخول، توجيه إلى صفحة التسجيل
        window.location.href = 'auth.html';
    }
});

// تسجيل الخروج
logoutBtn.addEventListener('click', () => {
    signOut(auth).then(() => {
        window.location.href = 'index.html';
    });
});