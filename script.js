// Application principale Viva-Mining
class VivaMiningApp {
    constructor() {
        this.currentUser = null;
        this.init();
    }

    async init() {
        await this.checkAuth();
        this.setupEventListeners();
        await this.loadUserData();
    }

    // Vérification de l'authentification
    async checkAuth() {
        const currentPath = window.location.pathname;

        // Récupérer l'utilisateur connecté
        const storedUser = JSON.parse(localStorage.getItem('viva_currentUser'));
        if (storedUser) {
            // Rafraîchir les données depuis la DB
            this.currentUser = await DB.getUser(storedUser.id);
            if (!this.currentUser) {
                // Utilisateur supprimé ou invalide
                localStorage.removeItem('viva_currentUser');
            } else {
                // Mettre à jour le stockage local au cas où
                localStorage.setItem('viva_currentUser', JSON.stringify(this.currentUser));
            }
        }

        const adminUser = JSON.parse(localStorage.getItem('viva_adminUser'));

        // Pages protégées - redirection si non connecté
        const protectedPages = ['/dashboard.html', '/produits.html', '/profil.html'];
        const isProtectedPage = protectedPages.some(page => currentPath.includes(page));

        if (isProtectedPage && !this.currentUser && !adminUser) {
            window.location.href = 'index.html';
            return;
        }

        // Page admin - vérification spécifique
        if (currentPath.includes('admin.html')) {
            if (!adminUser) {
                window.location.href = 'index.html';
                return;
            }
            this.initAdmin();
        }

        // Page de connexion - redirection si déjà connecté
        if (currentPath.includes('index.html') && (this.currentUser || adminUser)) {
            if (adminUser) {
                window.location.href = 'admin.html';
            } else {
                window.location.href = 'dashboard.html';
            }
        }
    }

    // Initialisation de l'espace admin
    initAdmin() {
        // Les fonctions admin sont chargées dans le fichier admin.html ou gérées ici si nécessaire
        // Pour simplifier, on garde la structure existante mais les données seront chargées dynamiquement
        if (window.showAdminSection) {
             showAdminSection('dashboard');
        }
    }

    // Configuration des événements
    setupEventListeners() {
        // Formulaire de connexion
        const loginForm = document.getElementById('loginFormElement');
        if (loginForm) {
            loginForm.addEventListener('submit', (e) => this.handleLogin(e));
        }

        // Formulaire d'inscription
        const registerForm = document.getElementById('registerFormElement');
        if (registerForm) {
            registerForm.addEventListener('submit', (e) => this.handleRegister(e));
        }

        // Formulaire de dépôt
        const depositForm = document.getElementById('depositForm');
        if (depositForm) {
            depositForm.addEventListener('submit', (e) => this.handleDeposit(e));
        }

        // Formulaire de retrait
        const withdrawalForm = document.getElementById('withdrawalForm');
        if (withdrawalForm) {
            withdrawalForm.addEventListener('submit', (e) => this.handleWithdrawal(e));
            // Calcul automatique des frais
            const amountInput = document.getElementById('withdrawalAmount');
            if (amountInput) {
                amountInput.addEventListener('input', () => this.calculateWithdrawalFees());
            }
        }

        // Modals
        this.setupModals();
    }

    // Gestion de la connexion
    async handleLogin(e) {
        e.preventDefault();

        const email = document.getElementById('loginEmail').value;
        const password = document.getElementById('loginPassword').value;

        // Vérification compte admin (insensible à la casse pour l'email)
        if (email.toLowerCase() === CONFIG.ADMIN.email.toLowerCase() && password === CONFIG.ADMIN.password) {
            localStorage.setItem('viva_adminUser', JSON.stringify({ email: email, role: 'admin' }));
            this.showNotification('Connexion admin réussie!', 'success');
            setTimeout(() => {
                window.location.href = 'admin.html';
            }, 1000);
            return;
        }

        // Vérification compte utilisateur normal via Firebase
        try {
            const user = await DB.getUserByEmail(email);

            if (user && user.password === password && !user.blocked) {
                this.currentUser = user;
                localStorage.setItem('viva_currentUser', JSON.stringify(user));
                this.showNotification('Connexion réussie!', 'success');
                setTimeout(() => {
                    window.location.href = 'dashboard.html';
                }, 1000);
            } else if (user && user.blocked) {
                this.showNotification('Votre compte est bloqué. Contactez le support.', 'error');
            } else {
                this.showNotification('Email ou mot de passe incorrect!', 'error');
            }
        } catch (error) {
            console.error(error);
            this.showNotification('Erreur de connexion', 'error');
        }
    }

    // Gestion de l'inscription
    async handleRegister(e) {
        e.preventDefault();

        const name = document.getElementById('registerName').value;
        const email = document.getElementById('registerEmail').value;
        const password = document.getElementById('registerPassword').value;
        const country = document.getElementById('registerCountry').value;

        // Validation de l'email
        if (!this.isValidEmail(email)) {
            this.showNotification('Format d\'email invalide!', 'error');
            return;
        }

        // Vérifier si l'email existe déjà
        const existingUser = await DB.getUserByEmail(email);
        if (existingUser) {
            this.showNotification('Cet email est déjà utilisé!', 'error');
            return;
        }

        // Gestion du parrainage
        const urlParams = new URLSearchParams(window.location.search);
        const referralCode = urlParams.get('ref');
        let referrerId = null;

        if (referralCode) {
             const referrer = await DB.getReferrer(referralCode);
             if (referrer) {
                 referrerId = referrer.id;
             }
        }

        // Créer le nouvel utilisateur
        const newUser = {
            id: 'user_' + Date.now(),
            name: name,
            email: email,
            password: password,
            country: country,
            balance: 0,
            totalEarnings: 0,
            referralCode: this.generateReferralCode(),
            referrerId: referrerId || null,
            activeReferrals: 0,
            referralBonus: 0,
            machines: [],
            // transactions removed from user object, stored in separate collection
            createdAt: new Date().toISOString(),
            blocked: false,
            hasPurchasedMachine: false
        };

        const result = await DB.createUser(newUser);

        if (result.success) {
            this.showNotification('Compte créé avec succès!', 'success');

            // Connexion automatique
            localStorage.setItem('viva_currentUser', JSON.stringify(newUser));
            setTimeout(() => {
                window.location.href = 'dashboard.html';
            }, 1500);
        } else {
            this.showNotification('Erreur lors de la création du compte: ' + result.error, 'error');
        }
    }

    // Gestion du dépôt (MANUEL)
    async handleDeposit(e) {
        e.preventDefault();

        const amount = parseInt(document.getElementById('depositAmount').value);
        const phone = document.getElementById('depositPhone').value;
        const operator = document.getElementById('depositOperator').value;

        if (amount < 100) {
            this.showNotification('Le montant minimum de dépôt est 100 FCFA', 'error');
            return;
        }

        const user = this.getCurrentUser();
        if (!user) return;

        // Création de la demande de dépôt manuel
        const depositData = {
            id: 'dep_' + Date.now(),
            userId: user.id,
            userName: user.name,
            userEmail: user.email,
            amount: amount,
            phone: phone,
            operator: operator,
            status: 'pending',
            date: new Date().toISOString()
        };

        const result = await DB.createDepositRequest(depositData);

        if (result.success) {
            // Enregistrer aussi dans l'historique des transactions (pending)
            await DB.createTransaction({
                id: 'tx_' + Date.now(),
                userId: user.id,
                type: 'deposit_request',
                amount: amount,
                description: `Demande de dépôt via ${operator} (${phone})`,
                date: new Date().toISOString(),
                status: 'pending'
            });

            this.showNotification('Demande de dépôt envoyée ! En attente de validation par l\'administrateur.', 'success');
            this.closeModal('depositModal');
        } else {
            this.showNotification('Erreur lors de la demande de dépôt', 'error');
        }
    }

    // Gestion du retrait
    async handleWithdrawal(e) {
        e.preventDefault();

        const amount = parseInt(document.getElementById('withdrawalAmount').value);
        const phone = document.getElementById('withdrawalPhone').value;
        const country = document.getElementById('withdrawalCountry').value;
        const operator = document.getElementById('withdrawalOperator').value;

        // Logique de validation et calcul (reprise de payment.js mais simplifiée ici ou appel à paymentSystem si on le garde)
        // Pour simplifier et centraliser, on utilise paymentSystem qui sera mis à jour
        if (typeof paymentSystem !== 'undefined') {
             const result = await paymentSystem.processWithdrawal(amount, phone, country, operator);
             if (result.success) {
                this.showNotification(result.message, 'success');
                this.closeModal('withdrawalModal');
                // Recharger les données
                await this.loadUserData();
                this.updateUI();
            } else {
                this.showNotification(result.message, 'error');
            }
        }
    }

    // Calcul des frais de retrait
    calculateWithdrawalFees() {
        const amount = parseInt(document.getElementById('withdrawalAmount').value) || 0;
        const fees = Math.round(amount * CONFIG.WITHDRAWAL.fee);
        const netAmount = amount - fees;

        document.getElementById('withdrawalFees').textContent = fees.toLocaleString();
        document.getElementById('withdrawalNet').textContent = netAmount.toLocaleString();
    }

    // Activation des machines
    async activateMachines() {
        const storedUser = this.getCurrentUser();
        if (!storedUser) return;

        // Récupérer la version la plus récente de l'utilisateur
        const user = await DB.getUser(storedUser.id);
        if (!user) return;

        const now = new Date();
        const todayReset = new Date(now.getFullYear(), now.getMonth(), now.getDate(), CONFIG.RESET_TIME.hour, CONFIG.RESET_TIME.minute);

        if (now < todayReset) {
            todayReset.setDate(todayReset.getDate() - 1);
        }

        const todayDate = todayReset.toDateString();
        const lastActivation = user.lastActivation;

        if (lastActivation === todayDate) {
            this.showNotification('Vous avez déjà activé vos machines aujourd\'hui! Revenez après 00h30.', 'error');
            return;
        }

        let dailyIncome = 0;
        if (user.machines) {
            user.machines.forEach(machine => {
                if (this.isMachineActive(machine)) {
                    dailyIncome += machine.dailyIncome * machine.quantity;
                }
            });
        }

        if (dailyIncome === 0) {
            this.showNotification('Aucune machine active trouvée!', 'error');
            return;
        }

        // Mettre à jour le solde et la date
        user.balance += dailyIncome;
        user.totalEarnings += dailyIncome;
        user.lastActivation = todayDate;

        // Transaction DB
        await DB.updateUser(user.id, {
            balance: user.balance,
            totalEarnings: user.totalEarnings,
            lastActivation: user.lastActivation
        });

        await DB.createTransaction({
            id: 'tx_' + Date.now(),
            userId: user.id,
            type: 'daily_income',
            amount: dailyIncome,
            description: `Revenus quotidiens des machines`,
            date: new Date().toISOString(),
            status: 'completed'
        });

        // Update local storage
        localStorage.setItem('viva_currentUser', JSON.stringify(user));
        this.currentUser = user;

        const btn = document.getElementById('activateBtn');
        if (btn) {
            btn.disabled = true;
            btn.textContent = '✅ Déjà activé aujourd\'hui - Retour après 00h30';
        }

        this.showNotification(`✅ Machines activées! +${dailyIncome.toLocaleString()} FCFA`, 'success');
        this.updateUI();
    }

    // Achat de machine
    async purchaseMachine(machineId, quantity = 1) {
        const storedUser = this.getCurrentUser();
        if (!storedUser) return;

        const user = await DB.getUser(storedUser.id);
        if (!user) return;

        const machineConfig = CONFIG.MACHINES.find(m => m.id === machineId);
        if (!machineConfig) return;

        const totalPrice = machineConfig.price * quantity;

        if (user.balance < totalPrice) {
            this.showNotification(`Solde insuffisant! Il vous manque ${(totalPrice - user.balance).toLocaleString()} FCFA`, 'error');
            return;
        }

        user.balance -= totalPrice;

        if (!user.machines) user.machines = [];
        const existingMachine = user.machines.find(m => m.id === machineId);
        if (existingMachine) {
            existingMachine.quantity += quantity;
            existingMachine.purchaseDate = new Date().toISOString();
        } else {
            user.machines.push({
                id: machineId,
                name: machineConfig.name,
                price: machineConfig.price,
                dailyIncome: machineConfig.dailyIncome,
                duration: machineConfig.duration,
                quantity: quantity,
                purchaseDate: new Date().toISOString(),
                active: true
            });
        }

        // Update User
        await DB.updateUser(user.id, {
            balance: user.balance,
            machines: user.machines
        });

        // Transaction
        await DB.createTransaction({
            id: 'tx_' + Date.now(),
            userId: user.id,
            type: 'machine_purchase',
            amount: -totalPrice,
            description: `Achat ${quantity}x ${machineConfig.name}`,
            date: new Date().toISOString(),
            status: 'completed'
        });

        // Referral check
        await this.checkReferralAfterPurchase(user.id);

        // Update local state
        localStorage.setItem('viva_currentUser', JSON.stringify(user));
        this.currentUser = user;

        this.showNotification(`✅ Achat réussi! ${quantity}x ${machineConfig.name}`, 'success');
        this.closeModal('purchaseModal');
        this.updateUI();
    }

    async checkReferralAfterPurchase(userId) {
        const user = await DB.getUser(userId);

        if (user && user.referrerId && !user.hasPurchasedMachine) {
            const referrer = await DB.getUser(user.referrerId);
            if (referrer) {
                const newActiveCount = (referrer.activeReferrals || 0) + 1;

                await DB.updateUser(user.id, { hasPurchasedMachine: true });
                await DB.updateUser(referrer.id, { activeReferrals: newActiveCount });

                // Check bonus for referrer
                referrer.activeReferrals = newActiveCount; // Update local object for checkReferralBonus
                await this.checkReferralBonus(referrer);
            }
        }
    }

    async checkReferralBonus(user) {
        const activeRefs = user.activeReferrals;
        let bonus = 0;

        for (const [threshold, amount] of Object.entries(CONFIG.REFERRAL_BONUS)) {
            if (activeRefs >= parseInt(threshold)) {
                bonus = Math.max(bonus, amount);
            }
        }

        if (bonus > (user.referralBonus || 0)) {
            const bonusToAdd = bonus - (user.referralBonus || 0);
            const newBalance = user.balance + bonusToAdd;

            await DB.updateUser(user.id, {
                balance: newBalance,
                referralBonus: bonus
            });

            await DB.createTransaction({
                id: 'tx_' + Date.now(),
                userId: user.id,
                type: 'referral_bonus',
                amount: bonusToAdd,
                description: `Bonus parrainage (${activeRefs} filleuls actifs)`,
                date: new Date().toISOString(),
                status: 'completed'
            });

            this.showNotification(`🎉 Bonus parrainage! +${bonusToAdd.toLocaleString()} FCFA pour ${activeRefs} filleuls actifs`, 'success');
        }
    }

    isMachineActive(machine) {
        const purchaseDate = new Date(machine.purchaseDate);
        const expiryDate = new Date(purchaseDate.getTime() + machine.duration * 24 * 60 * 60 * 1000);
        return new Date() < expiryDate && machine.active;
    }

    generateReferralCode() {
        return 'VIVA' + Math.random().toString(36).substr(2, 8).toUpperCase();
    }

    // Gestion des modals
    setupModals() {
        window.onclick = (event) => {
            const modals = document.getElementsByClassName('modal');
            for (let modal of modals) {
                if (event.target === modal) {
                    modal.style.display = 'none';
                }
            }
        }

        const closeButtons = document.getElementsByClassName('close');
        for (let btn of closeButtons) {
            btn.onclick = function() {
                this.closest('.modal').style.display = 'none';
            }
        }
    }

    showDepositModal() {
        document.getElementById('depositModal').style.display = 'block';
    }

    showWithdrawalModal() {
        document.getElementById('withdrawalModal').style.display = 'block';
        this.calculateWithdrawalFees();
    }

    showPurchaseModal(machineId) {
        const machine = CONFIG.MACHINES.find(m => m.id === machineId);
        if (!machine) return;

        document.getElementById('modalMachineName').textContent = machine.name;
        document.getElementById('modalMachinePrice').textContent = machine.price.toLocaleString();
        document.getElementById('modalMachineIncome').textContent = machine.dailyIncome.toLocaleString();
        document.getElementById('modalMachineDuration').textContent = machine.duration;

        document.getElementById('purchaseModal').style.display = 'block';
    }

    closeModal(modalId) {
        document.getElementById(modalId).style.display = 'none';
    }

    updateUI() {
        const user = this.getCurrentUser();
        if (!user) return;

        const balanceElements = document.querySelectorAll('#currentBalance, #userBalance');
        balanceElements.forEach(el => {
            if (el) el.textContent = user.balance.toLocaleString();
        });

        const earningsElements = document.querySelectorAll('#totalEarnings, #userTotalEarnings');
        earningsElements.forEach(el => {
            if (el) el.textContent = user.totalEarnings.toLocaleString();
        });

        const emailElement = document.getElementById('userEmail');
        if (emailElement) emailElement.textContent = user.email;

        const activeMachinesElement = document.getElementById('activeMachines');
        if (activeMachinesElement) {
            const activeCount = user.machines ? user.machines.filter(m => this.isMachineActive(m)).length : 0;
            activeMachinesElement.textContent = activeCount;
        }

        this.updateReferralUI(user);
    }

    updateReferralUI(user) {
        const refLink = document.getElementById('referralLink') || document.getElementById('userReferralLink');
        if (refLink) {
            refLink.value = `${window.location.origin}/index.html?ref=${user.referralCode}`;
        }

        const activeRefElements = document.querySelectorAll('#activeReferrals, #activeRefCount');
        activeRefElements.forEach(el => {
            if (el) el.textContent = user.activeReferrals || 0;
        });

        const bonusElements = document.querySelectorAll('#referralBonus, #totalRefBonus');
        bonusElements.forEach(el => {
            if (el) el.textContent = (user.referralBonus || 0).toLocaleString() + ' FCFA';
        });
    }

    async loadUserData() {
        if (window.location.pathname.includes('dashboard.html')) {
            await this.loadDashboard();
        } else if (window.location.pathname.includes('produits.html')) {
            this.loadProducts();
        } else if (window.location.pathname.includes('profil.html')) {
            this.loadProfile();
        }
    }

    async loadDashboard() {
        const storedUser = this.getCurrentUser();
        if (!storedUser) return;

        // Refresh user data
        this.currentUser = await DB.getUser(storedUser.id);
        localStorage.setItem('viva_currentUser', JSON.stringify(this.currentUser));

        this.updateUI();

        const user = this.currentUser;
        const now = new Date();
        const todayReset = new Date(now.getFullYear(), now.getMonth(), now.getDate(), CONFIG.RESET_TIME.hour, CONFIG.RESET_TIME.minute);

        if (now < todayReset) {
            todayReset.setDate(todayReset.getDate() - 1);
        }

        const todayDate = todayReset.toDateString();

        const btn = document.getElementById('activateBtn');
        if (btn) {
            if (user.lastActivation === todayDate) {
                btn.disabled = true;
                btn.textContent = '✅ Déjà activé aujourd\'hui - Retour après 00h30';
            } else {
                btn.disabled = false;
                btn.textContent = '🔄 Activer Mes Machines Aujourd\'hui';
            }
        }
    }

    loadProducts() {
        const container = document.getElementById('machinesContainer');
        if (!container) return;

        container.innerHTML = CONFIG.MACHINES.map(machine => `
            <div class="machine-card">
                <h3>${machine.name}</h3>
                <div class="machine-price">${machine.price.toLocaleString()} FCFA</div>
                <div class="machine-income">+${machine.dailyIncome.toLocaleString()} FCFA/jour</div>
                <p>Durée: ${machine.duration} jours</p>
                <button class="btn-primary" onclick="vivaApp.showPurchaseModal('${machine.id}')">
                    Acheter Maintenant
                </button>
            </div>
        `).join('');

        this.loadUserMachines();
    }

    loadUserMachines() {
        const container = document.getElementById('userMachinesList');
        const user = this.getCurrentUser();
        if (!container || !user) return;

        if (!user.machines || user.machines.length === 0) {
            container.innerHTML = '<p>Aucune machine achetée pour le moment.</p>';
            return;
        }

        container.innerHTML = user.machines.map(machine => {
            const isActive = this.isMachineActive(machine);
            const purchaseDate = new Date(machine.purchaseDate);
            const expiryDate = new Date(purchaseDate.getTime() + machine.duration * 24 * 60 * 60 * 1000);
            const daysLeft = Math.ceil((expiryDate - new Date()) / (1000 * 60 * 60 * 24));

            return `
                <div class="machine-card ${!isActive ? 'expired' : ''}">
                    <h3>${machine.name} x${machine.quantity}</h3>
                    <div class="machine-income">+${(machine.dailyIncome * machine.quantity).toLocaleString()} FCFA/jour</div>
                    <p>Statut: <strong>${isActive ? '🟢 Actif' : '🔴 Expiré'}</strong></p>
                    <p>Jours restants: ${isActive ? daysLeft : 0}</p>
                    <p>Acheté le: ${purchaseDate.toLocaleDateString()}</p>
                </div>
            `;
        }).join('');
    }

    loadProfile() {
        this.updateUI();
    }

    getCurrentUser() {
        return JSON.parse(localStorage.getItem('viva_currentUser'));
    }

    isValidEmail(email) {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        return emailRegex.test(email);
    }

    showNotification(message, type = 'info') {
        const notification = document.createElement('div');
        notification.className = `notification ${type}`;
        notification.textContent = message;
        document.body.appendChild(notification);
        setTimeout(() => {
            notification.remove();
        }, 5000);
    }

    logout() {
        localStorage.removeItem('viva_currentUser');
        window.location.href = 'index.html';
    }

    adminLogout() {
        localStorage.removeItem('viva_adminUser');
        window.location.href = 'index.html';
    }
}

// Initialisation de l'application
const vivaApp = new VivaMiningApp();

// Exposer globalement pour les événements HTML
window.vivaApp = vivaApp;
window.showLogin = showLogin;
window.showRegister = showRegister;
window.showDepositModal = showDepositModal;
window.showWithdrawalModal = showWithdrawalModal;
window.activateMachines = activateMachines;
window.confirmPurchase = confirmPurchase;
window.copyReferralLink = copyReferralLink;
window.copyUserReferralLink = copyUserReferralLink;
window.showAdminSection = showAdminSection;
window.logout = logout;
window.adminLogout = adminLogout;
