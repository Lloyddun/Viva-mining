// Application principale Viva-Mining
class VivaMiningApp {
    constructor() {
        this.currentUser = null;
        this.init();
    }

    init() {
        this.checkAuth();
        this.setupEventListeners();
        this.loadUserData();
    }

    // Vérification de l'authentification
    checkAuth() {
        const currentPath = window.location.pathname;
        
        // Récupérer l'utilisateur connecté
        this.currentUser = JSON.parse(localStorage.getItem('viva_currentUser'));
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
        this.loadAdminDashboard();
        this.setupAdminEventListeners();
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

        // Vérification compte admin
        if (email === CONFIG.ADMIN.email && password === CONFIG.ADMIN.password) {
            localStorage.setItem('viva_adminUser', JSON.stringify({ email: email, role: 'admin' }));
            this.showNotification('Connexion admin réussie!', 'success');
            setTimeout(() => {
                window.location.href = 'admin.html';
            }, 1000);
            return;
        }

        // Vérification compte utilisateur normal
        const users = JSON.parse(localStorage.getItem('viva_users')) || [];
        const user = users.find(u => u.email === email && u.password === password && !u.blocked);

        if (user) {
            localStorage.setItem('viva_currentUser', JSON.stringify(user));
            this.showNotification('Connexion réussie!', 'success');
            setTimeout(() => {
                window.location.href = 'dashboard.html';
            }, 1000);
        } else {
            this.showNotification('Email ou mot de passe incorrect!', 'error');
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
        const users = JSON.parse(localStorage.getItem('viva_users')) || [];
        if (users.find(u => u.email === email)) {
            this.showNotification('Cet email est déjà utilisé!', 'error');
            return;
        }

        // Gestion du parrainage
        const urlParams = new URLSearchParams(window.location.search);
        const referrerId = urlParams.get('ref');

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
            transactions: [],
            createdAt: new Date().toISOString(),
            blocked: false,
            hasPurchasedMachine: false // NOUVEAU: Pour suivre les filleuls actifs
        };

        users.push(newUser);
        localStorage.setItem('viva_users', JSON.stringify(users));

        this.showNotification('Compte créé avec succès!', 'success');
        
        // Connexion automatique
        localStorage.setItem('viva_currentUser', JSON.stringify(newUser));
        setTimeout(() => {
            window.location.href = 'dashboard.html';
        }, 1500);
    }

    // Gestion du dépôt
    async handleDeposit(e) {
        e.preventDefault();
        
        const amount = parseInt(document.getElementById('depositAmount').value);
        const phone = document.getElementById('depositPhone').value;
        const operator = document.getElementById('depositOperator').value;

        if (amount < 100) {
            this.showNotification('Le montant minimum de dépôt est 100 FCFA', 'error');
            return;
        }

        const result = await paymentSystem.makeDeposit(amount, phone, operator);
        
        if (result.success) {
            this.showNotification('Redirection vers le paiement...', 'success');
            setTimeout(() => {
                window.location.href = result.url;
            }, 2000);
        } else {
            this.showNotification(result.message, 'error');
        }
    }

    // Gestion du retrait
    async handleWithdrawal(e) {
        e.preventDefault();
        
        const amount = parseInt(document.getElementById('withdrawalAmount').value);
        const phone = document.getElementById('withdrawalPhone').value;
        const country = document.getElementById('withdrawalCountry').value;
        const operator = document.getElementById('withdrawalOperator').value;

        const result = paymentSystem.processWithdrawal(amount, phone, country, operator);
        
        if (result.success) {
            this.showNotification(result.message, 'success');
            this.closeModal('withdrawalModal');
            this.updateUI();
        } else {
            this.showNotification(result.message, 'error');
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

    // Activation des machines - CORRIGÉE POUR 00h30
    activateMachines() {
        const user = this.getCurrentUser();
        if (!user) return;

        const now = new Date();
        const todayReset = new Date(now.getFullYear(), now.getMonth(), now.getDate(), CONFIG.RESET_TIME.hour, CONFIG.RESET_TIME.minute);
        
        // Si l'heure actuelle est avant 00h30, utiliser la date d'hier
        if (now < todayReset) {
            todayReset.setDate(todayReset.getDate() - 1);
        }

        const todayDate = todayReset.toDateString();
        const lastActivation = user.lastActivation;

        // Vérifier si déjà activé aujourd'hui
        if (lastActivation === todayDate) {
            this.showNotification('Vous avez déjà activé vos machines aujourd\'hui! Revenez après 00h30.', 'error');
            return;
        }

        // Calculer les revenus
        let dailyIncome = 0;
        user.machines.forEach(machine => {
            if (this.isMachineActive(machine)) {
                dailyIncome += machine.dailyIncome * machine.quantity;
            }
        });

        if (dailyIncome === 0) {
            this.showNotification('Aucune machine active trouvée!', 'error');
            return;
        }

        // Mettre à jour le solde
        user.balance += dailyIncome;
        user.totalEarnings += dailyIncome;
        user.lastActivation = todayDate;

        // Enregistrer la transaction
        this.recordTransaction(user.id, {
            type: 'daily_income',
            amount: dailyIncome,
            description: `Revenus quotidiens des machines`
        });

        // Sauvegarder
        this.updateUser(user);
        
        // Désactiver le bouton
        const btn = document.getElementById('activateBtn');
        if (btn) {
            btn.disabled = true;
            btn.textContent = '✅ Déjà activé aujourd\'hui - Retour après 00h30';
        }
        
        this.showNotification(`✅ Machines activées! +${dailyIncome.toLocaleString()} FCFA`, 'success');
        this.updateUI();
    }

    // Achat de machine - CORRIGÉE POUR PARRAINAGE
    purchaseMachine(machineId, quantity = 1) {
        const user = this.getCurrentUser();
        if (!user) return;

        const machineConfig = CONFIG.MACHINES.find(m => m.id === machineId);
        if (!machineConfig) return;

        const totalPrice = machineConfig.price * quantity;

        // Vérifier le solde
        if (user.balance < totalPrice) {
            this.showNotification(`Solde insuffisant! Il vous manque ${(totalPrice - user.balance).toLocaleString()} FCFA`, 'error');
            return;
        }

        // Déduire le prix
        user.balance -= totalPrice;

        // Ajouter ou mettre à jour la machine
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

        // ✅ CORRECTION: Vérifier le parrainage APRÈS achat
        this.checkReferralAfterPurchase(user.id);

        // Enregistrer la transaction
        this.recordTransaction(user.id, {
            type: 'machine_purchase',
            amount: -totalPrice,
            description: `Achat ${quantity}x ${machineConfig.name}`
        });

        // Sauvegarder
        this.updateUser(user);
        this.showNotification(`✅ Achat réussi! ${quantity}x ${machineConfig.name}`, 'success');
        this.closeModal('purchaseModal');
        this.updateUI();
    }

    // ✅ NOUVELLE FONCTION: Vérifier parrainage après achat
    checkReferralAfterPurchase(userId) {
        const users = JSON.parse(localStorage.getItem('viva_users')) || [];
        const user = users.find(u => u.id === userId);
        
        if (user && user.referrerId && !user.hasPurchasedMachine) {
            const referrer = users.find(u => u.id === user.referrerId);
            if (referrer) {
                referrer.activeReferrals = (referrer.activeReferrals || 0) + 1;
                user.hasPurchasedMachine = true; // Marquer comme ayant acheté
                
                // Vérifier les bonus de parrainage
                this.checkReferralBonus(referrer);
                
                localStorage.setItem('viva_users', JSON.stringify(users));
                
                // Notification pour le parrain
                this.showNotification(`🎉 Nouveau filleul actif! ${user.name} a acheté une machine.`, 'success');
            }
        }
    }

    // Vérifier si une machine est active
    isMachineActive(machine) {
        const purchaseDate = new Date(machine.purchaseDate);
        const expiryDate = new Date(purchaseDate.getTime() + machine.duration * 24 * 60 * 60 * 1000);
        return new Date() < expiryDate && machine.active;
    }

    // Génération code de parrainage
    generateReferralCode() {
        return 'VIVA' + Math.random().toString(36).substr(2, 8).toUpperCase();
    }

    // Vérification des bonus de parrainage
    checkReferralBonus(user) {
        const activeRefs = user.activeReferrals;
        let bonus = 0;

        // Trouver le palier atteint
        for (const [threshold, amount] of Object.entries(CONFIG.REFERRAL_BONUS)) {
            if (activeRefs >= parseInt(threshold)) {
                bonus = Math.max(bonus, amount);
            }
        }

        // Appliquer le bonus si supérieur au bonus actuel
        if (bonus > user.referralBonus) {
            const bonusToAdd = bonus - user.referralBonus;
            user.balance += bonusToAdd;
            user.referralBonus = bonus;

            this.recordTransaction(user.id, {
                type: 'referral_bonus',
                amount: bonusToAdd,
                description: `Bonus parrainage (${activeRefs} filleuls actifs)`
            });

            this.showNotification(`🎉 Bonus parrainage! +${bonusToAdd.toLocaleString()} FCFA pour ${activeRefs} filleuls actifs`, 'success');
        }
    }

    // Gestion des modals
    setupModals() {
        // Fermer modal en cliquant en dehors
        window.onclick = (event) => {
            const modals = document.getElementsByClassName('modal');
            for (let modal of modals) {
                if (event.target === modal) {
                    modal.style.display = 'none';
                }
            }
        }

        // Boutons de fermeture
        const closeButtons = document.getElementsByClassName('close');
        for (let btn of closeButtons) {
            btn.onclick = function() {
                this.closest('.modal').style.display = 'none';
            }
        }
    }

    // Affichage des modals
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

    // Mise à jour de l'interface
    updateUI() {
        const user = this.getCurrentUser();
        if (!user) return;

        // Mettre à jour les soldes
        const balanceElements = document.querySelectorAll('#currentBalance, #userBalance');
        balanceElements.forEach(el => {
            if (el) el.textContent = user.balance.toLocaleString();
        });

        const earningsElements = document.querySelectorAll('#totalEarnings, #userTotalEarnings');
        earningsElements.forEach(el => {
            if (el) el.textContent = user.totalEarnings.toLocaleString();
        });

        // Mettre à jour l'email
        const emailElement = document.getElementById('userEmail');
        if (emailElement) emailElement.textContent = user.email;

        // Mettre à jour les machines actives
        const activeMachinesElement = document.getElementById('activeMachines');
        if (activeMachinesElement) {
            const activeCount = user.machines.filter(m => this.isMachineActive(m)).length;
            activeMachinesElement.textContent = activeCount;
        }

        // Mettre à jour le parrainage
        this.updateReferralUI(user);
    }

    // Mise à jour de l'interface parrainage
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

    // Chargement des données utilisateur
    loadUserData() {
        if (window.location.pathname.includes('dashboard.html')) {
            this.loadDashboard();
        } else if (window.location.pathname.includes('produits.html')) {
            this.loadProducts();
        } else if (window.location.pathname.includes('profil.html')) {
            this.loadProfile();
        }
    }

    // Chargement du dashboard - CORRIGÉ POUR 00h30
    loadDashboard() {
        this.updateUI();
        
        const user = this.getCurrentUser();
        if (!user) return;

        const now = new Date();
        const todayReset = new Date(now.getFullYear(), now.getMonth(), now.getDate(), CONFIG.RESET_TIME.hour, CONFIG.RESET_TIME.minute);
        
        if (now < todayReset) {
            todayReset.setDate(todayReset.getDate() - 1);
        }

        const todayDate = todayReset.toDateString();
        
        // Vérifier activation du jour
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

    // Chargement des produits
    loadProducts() {
        const container = document.getElementById('machinesContainer');
        if (!container) return;

        // Afficher les machines disponibles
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

        // Afficher les machines de l'utilisateur
        this.loadUserMachines();
    }

    // Chargement des machines de l'utilisateur
    loadUserMachines() {
        const container = document.getElementById('userMachinesList');
        const user = this.getCurrentUser();
        if (!container || !user) return;

        if (user.machines.length === 0) {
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

    // Chargement du profil
    loadProfile() {
        this.updateUI();
    }

    // ADMIN FUNCTIONS
    setupAdminEventListeners() {
        // Rien de spécifique pour le moment
    }

    // Chargement du dashboard admin
    loadAdminDashboard() {
        this.updateAdminStats();
        this.loadAdminWithdrawals();
        this.loadAdminUsers();
        this.loadAdminHistory();
        this.loadGiftUsers();
    }

    // Mise à jour des statistiques admin
    updateAdminStats() {
        const users = JSON.parse(localStorage.getItem('viva_users')) || [];
        const transactions = JSON.parse(localStorage.getItem('viva_transactions')) || [];
        const withdrawals = JSON.parse(localStorage.getItem('viva_withdrawals')) || [];

        // Calcul des statistiques
        const totalUsers = users.length;
        const totalMoneyReceived = transactions
            .filter(t => t.type === 'deposit' && t.status === 'completed')
            .reduce((sum, t) => sum + t.amount, 0);
        
        const totalWithdrawals = withdrawals
            .filter(w => w.status === 'completed')
            .reduce((sum, w) => sum + w.amount, 0);
        
        const totalFees = withdrawals
            .filter(w => w.status === 'completed')
            .reduce((sum, w) => sum + w.fees, 0);
        
        const totalAccountMoney = users.reduce((sum, u) => sum + u.balance, 0);

        // Mise à jour de l'interface
        document.getElementById('totalUsers').textContent = totalUsers;
        document.getElementById('totalMoneyReceived').textContent = totalMoneyReceived.toLocaleString() + ' FCFA';
        document.getElementById('totalWithdrawals').textContent = totalWithdrawals.toLocaleString() + ' FCFA';
        document.getElementById('totalFees').textContent = totalFees.toLocaleString() + ' FCFA';
        document.getElementById('totalAccountMoney').textContent = totalAccountMoney.toLocaleString() + ' FCFA';
    }

    // Chargement des retraits admin
    loadAdminWithdrawals() {
        const container = document.getElementById('withdrawalsList');
        const withdrawals = JSON.parse(localStorage.getItem('viva_withdrawals')) || [];
        
        const pendingWithdrawals = withdrawals.filter(w => w.status === 'pending');

        if (pendingWithdrawals.length === 0) {
            container.innerHTML = '<p>Aucune demande de retrait en attente.</p>';
            return;
        }

        container.innerHTML = pendingWithdrawals.map(withdrawal => `
            <div class="withdrawal-item">
                <div class="withdrawal-info">
                    <strong>${withdrawal.userName}</strong>
                    <p>${withdrawal.phoneNumber} • ${withdrawal.operator} • ${withdrawal.country}</p>
                    <p>Montant: ${withdrawal.amount.toLocaleString()} FCFA</p>
                    <p>Frais: ${withdrawal.fees.toLocaleString()} FCFA</p>
                    <p>Net: ${(withdrawal.amount - withdrawal.fees).toLocaleString()} FCFA</p>
                    <small>${new Date(withdrawal.date).toLocaleString()}</small>
                </div>
                <div class="withdrawal-actions">
                    <button class="btn-success" onclick="vivaApp.approveWithdrawal('${withdrawal.id}')">✅ Approuver</button>
                    <button class="btn-warning" onclick="vivaApp.rejectWithdrawal('${withdrawal.id}')">❌ Refuser</button>
                </div>
            </div>
        `).join('');
    }

    // Approuver un retrait
    approveWithdrawal(withdrawalId) {
        const withdrawals = JSON.parse(localStorage.getItem('viva_withdrawals')) || [];
        const withdrawal = withdrawals.find(w => w.id === withdrawalId);
        
        if (withdrawal) {
            withdrawal.status = 'completed';
            withdrawal.processedAt = new Date().toISOString();
            
            localStorage.setItem('viva_withdrawals', JSON.stringify(withdrawals));
            this.showNotification('Retrait approuvé avec succès!', 'success');
            this.loadAdminWithdrawals();
            this.updateAdminStats();
        }
    }

    // Refuser un retrait
    rejectWithdrawal(withdrawalId) {
        const withdrawals = JSON.parse(localStorage.getItem('viva_withdrawals')) || [];
        const users = JSON.parse(localStorage.getItem('viva_users')) || [];
        
        const withdrawal = withdrawals.find(w => w.id === withdrawalId);
        if (withdrawal) {
            // Rembourser l'utilisateur
            const user = users.find(u => u.id === withdrawal.userId);
            if (user) {
                user.balance += withdrawal.total; // total = amount + fees
                this.updateUser(user);
            }

            withdrawal.status = 'rejected';
            withdrawal.processedAt = new Date().toISOString();
            
            localStorage.setItem('viva_withdrawals', JSON.stringify(withdrawals));
            this.showNotification('Retrait refusé et montant remboursé!', 'success');
            this.loadAdminWithdrawals();
            this.updateAdminStats();
        }
    }

    // Chargement des utilisateurs admin
    loadAdminUsers() {
        const container = document.getElementById('usersList');
        const users = JSON.parse(localStorage.getItem('viva_users')) || [];

        if (users.length === 0) {
            container.innerHTML = '<p>Aucun utilisateur inscrit.</p>';
            return;
        }

        container.innerHTML = users.map(user => `
            <div class="user-item ${user.blocked ? 'blocked' : ''}">
                <div class="user-info">
                    <strong>${user.name}</strong>
                    <p>${user.email} • ${user.country}</p>
                    <p>Solde: ${user.balance.toLocaleString()} FCFA</p>
                    <p>Inscrit le: ${new Date(user.createdAt).toLocaleDateString()}</p>
                    <p>Filleuls actifs: ${user.activeReferrals || 0}</p>
                </div>
                <div class="user-actions">
                    <button class="${user.blocked ? 'btn-success' : 'btn-warning'}" 
                            onclick="vivaApp.toggleUserBlock('${user.id}')">
                        ${user.blocked ? '✅ Débloquer' : '🚫 Bloquer'}
                    </button>
                </div>
            </div>
        `).join('');
    }

    // Bloquer/Débloquer un utilisateur
    toggleUserBlock(userId) {
        const users = JSON.parse(localStorage.getItem('viva_users')) || [];
        const user = users.find(u => u.id === userId);
        
        if (user) {
            user.blocked = !user.blocked;
            localStorage.setItem('viva_users', JSON.stringify(users));
            this.showNotification(`Utilisateur ${user.blocked ? 'bloqué' : 'débloqué'}!`, 'success');
            this.loadAdminUsers();
        }
    }

    // Chargement de l'historique admin
    loadAdminHistory() {
        const container = document.getElementById('transactionsList');
        const transactions = JSON.parse(localStorage.getItem('viva_transactions')) || [];
        const users = JSON.parse(localStorage.getItem('viva_users')) || [];

        // Trier par date (plus récent en premier)
        const sortedTransactions = transactions.sort((a, b) => new Date(b.date) - new Date(a.date));

        if (sortedTransactions.length === 0) {
            container.innerHTML = '<p>Aucune transaction enregistrée.</p>';
            return;
        }

        container.innerHTML = sortedTransactions.map(transaction => {
            const user = users.find(u => u.id === transaction.userId);
            const userName = user ? user.name : 'Utilisateur inconnu';
            const amountClass = transaction.amount > 0 ? 'positive' : 'negative';

            return `
                <div class="transaction-item">
                    <div class="transaction-info">
                        <strong>${userName}</strong>
                        <p>${transaction.description}</p>
                        <small>${new Date(transaction.date).toLocaleString()}</small>
                    </div>
                    <div class="transaction-amount ${amountClass}">
                        ${transaction.amount > 0 ? '+' : ''}${transaction.amount.toLocaleString()} FCFA
                    </div>
                </div>
            `;
        }).join('');
    }

    // Chargement des utilisateurs pour les cadeaux
    loadGiftUsers() {
        const select = document.getElementById('giftUserSelect');
        const users = JSON.parse(localStorage.getItem('viva_users')) || [];

        select.innerHTML = '<option value="">Sélectionner un utilisateur</option>' +
            users.map(user => `
                <option value="${user.id}">${user.name} (${user.email}) - ${user.balance.toLocaleString()} FCFA</option>
            `).join('');
    }

    // Envoi de cadeau
    sendGift() {
        const userId = document.getElementById('giftUserSelect').value;
        const amount = parseInt(document.getElementById('giftAmount').value);

        if (!userId || !amount || amount < 1) {
            this.showNotification('Veuillez sélectionner un utilisateur et un montant valide!', 'error');
            return;
        }

        const users = JSON.parse(localStorage.getItem('viva_users')) || [];
        const user = users.find(u => u.id === userId);

        if (user) {
            user.balance += amount;
            
            // Enregistrer la transaction
            this.recordTransaction(user.id, {
                type: 'admin_gift',
                amount: amount,
                description: `Cadeau de l'administrateur`
            });

            localStorage.setItem('viva_users', JSON.stringify(users));
            
            // Mettre à jour l'interface admin
            this.updateAdminStats();
            this.loadGiftUsers();
            
            this.showNotification(`🎁 Cadeau de ${amount.toLocaleString()} FCFA envoyé à ${user.name}!`, 'success');
            
            // Réinitialiser le formulaire
            document.getElementById('giftAmount').value = '';
        }
    }

    // UTILITAIRES
    getCurrentUser() {
        return JSON.parse(localStorage.getItem('viva_currentUser'));
    }

    updateUser(user) {
        const users = JSON.parse(localStorage.getItem('viva_users')) || [];
        const index = users.findIndex(u => u.id === user.id);
        
        if (index !== -1) {
            users[index] = user;
            localStorage.setItem('viva_users', JSON.stringify(users));
            localStorage.setItem('viva_currentUser', JSON.stringify(user));
        }
    }

    recordTransaction(userId, transactionData) {
        const transactions = JSON.parse(localStorage.getItem('viva_transactions')) || [];
        const transaction = {
            id: 'tx_' + Date.now(),
            userId: userId,
            date: new Date().toISOString(),
            status: 'completed',
            ...transactionData
        };

        transactions.push(transaction);
        localStorage.setItem('viva_transactions', JSON.stringify(transactions));
    }

    isValidEmail(email) {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        return emailRegex.test(email);
    }

    showNotification(message, type = 'info') {
        // Créer l'élément de notification
        const notification = document.createElement('div');
        notification.className = `notification ${type}`;
        notification.textContent = message;

        // Ajouter au body
        document.body.appendChild(notification);

        // Supprimer après 5 secondes
        setTimeout(() => {
            notification.remove();
        }, 5000);
    }

    // Déconnexion
    logout() {
        localStorage.removeItem('viva_currentUser');
        window.location.href = 'index.html';
    }

    adminLogout() {
        localStorage.removeItem('viva_adminUser');
        window.location.href = 'index.html';
    }
}

// Fonctions globales pour les événements HTML
function showLogin() {
    document.getElementById('loginForm').classList.add('active');
    document.getElementById('registerForm').classList.remove('active');
}

function showRegister() {
    document.getElementById('registerForm').classList.add('active');
    document.getElementById('loginForm').classList.remove('active');
}

function showDepositModal() {
    vivaApp.showDepositModal();
}

function showWithdrawalModal() {
    vivaApp.showWithdrawalModal();
}

function activateMachines() {
    vivaApp.activateMachines();
}

function confirmPurchase() {
    const machineId = document.getElementById('modalMachineName').textContent;
    const quantity = parseInt(document.getElementById('purchaseQuantity').value);
    vivaApp.purchaseMachine(machineId, quantity);
}

function copyReferralLink() {
    const input = document.getElementById('referralLink') || document.getElementById('userReferralLink');
    input.select();
    document.execCommand('copy');
    vivaApp.showNotification('Lien copié dans le presse-papier!', 'success');
}

function copyUserReferralLink() {
    copyReferralLink();
}

function showAdminSection(sectionName) {
    // Masquer toutes les sections
    const sections = document.querySelectorAll('.admin-section');
    sections.forEach(section => section.classList.remove('active'));

    // Désactiver tous les liens
    const links = document.querySelectorAll('.admin-nav-link');
    links.forEach(link => link.classList.remove('active'));

    // Afficher la section demandée
    document.getElementById(`admin-${sectionName}`).classList.add('active');

    // Activer le lien correspondant
    event.target.classList.add('active');

    // Recharger les données si nécessaire
    if (sectionName === 'dashboard') {
        vivaApp.updateAdminStats();
    } else if (sectionName === 'withdrawals') {
        vivaApp.loadAdminWithdrawals();
    } else if (sectionName === 'users') {
        vivaApp.loadAdminUsers();
    } else if (sectionName === 'history') {
        vivaApp.loadAdminHistory();
    }
}

function logout() {
    vivaApp.logout();
}

function adminLogout() {
    vivaApp.adminLogout();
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