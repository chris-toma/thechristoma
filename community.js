import { auth, db } from './firebase-config.js';
import { 
    collection,
    getDocs,
    query,
    orderBy
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

// Check if user is logged in
auth.onAuthStateChanged((user) => {
    if (!user) {
        // User is not signed in
        window.location.href = 'login.html';
    }
});

// Load users
async function loadUsers() {
    const usersList = document.getElementById('usersList');
    const usersQuery = query(collection(db, "users"), orderBy("createdAt", "desc"));

    try {
        const querySnapshot = await getDocs(usersQuery);
        usersList.innerHTML = ''; // Clear existing content

        querySnapshot.forEach((doc) => {
            const user = doc.data();
            const userCard = document.createElement('div');
            userCard.className = 'user-card';
            userCard.innerHTML = `
                <h3>${user.name}</h3>
                <p>${user.email}</p>
                <p class="join-date">Joined: ${new Date(user.createdAt).toLocaleDateString()}</p>
            `;
            usersList.appendChild(userCard);
        });
    } catch (error) {
        console.error("Error loading users:", error);
        usersList.innerHTML = '<p class="error">Error loading users. Please try again later.</p>';
    }
}

// Load users when the page loads
document.addEventListener('DOMContentLoaded', loadUsers); 