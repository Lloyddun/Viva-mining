// payment.js - Système de paiement Money Fusion
class PaymentSystem {
    constructor() {
        this.apiUrl = "https://www.pay.moneyfusion.net/Mining/77e5ba7796a71a77/pay/";
        this.statusUrl = "https://www.pay.moneyfusion.net/paiementNotif";
        this.webhookUrl = window.location.origin + "/api/webhook";
    }

    async makeDeposit(amount, phoneNumber, operator) {
        const user = JSON.parse(localStorage.getItem('viva_currentUser'));
        if (!user) {
            return { success: false, message: 'Utilisateur non connecté' };
        }
        
        try {
            const paymentData = {
                totalPrice: amount,
                article: [{
                    "depot_mining": amount,
                    "service": "Dépôt portefeuille MINING",
                    "user_id": user.id
                }],
                personal_Info: [{
                    userId: user.id,
                    type: "depot_portefeuille",
                    amount: amount,
                    operator: operator
                }],
                numeroSend: this.formatPhoneNumber(phoneNumber),
                nomclient: user.name,
                return_url: `${window.location.origin}/dashboard.html`,
                webhook_url: this.webhookUrl
            };

            console.log('Envoi demande paiement:', paymentData);

            const result = await this.makePaymentRequest(paymentData);
            
            if (result.statut) {
                this.savePendingTransaction({
                    token: result.token,
                    userId: user.id,
                    amount: amount,
                    type: 'deposit',
                    status: 'pending',
                    date: new Date().toISOString(),
                    phone: phoneNumber,
                    operator: operator
                });
                
                return {
                    success: true,
                    token: result.token,
                    message: result.message,
                    url: result.url
                };
            } else {
                return {
                    success: false,
                    message: result.message || 'Erreur lors de la demande de paiement'
                };
            }
        } catch (error) {
            console.error('Erreur makeDeposit:', error);
            return {
                success: false,
                message: 'Erreur de connexion au service de paiement'
            };
        }
    }

    async makePaymentRequest(paymentData) {
        try {
            const response = await fetch(this.apiUrl, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(paymentData)
            });

            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }

            const data = await response.json();
            console.log('Réponse API Money Fusion:', data);
            return data;

        } catch (error) {
            console.error('Erreur API Money Fusion:', error);
            // Fallback en mode simulation pour les tests
            return await this.simulatePayment(paymentData);
        }
    }

    async simulatePayment(paymentData) {
        return new Promise((resolve) => {
            setTimeout(() => {
                resolve({
                    statut: true,
                    token: "sim_" + Date.now(),
                    message: "Paiement simulé - En attente de confirmation",
                    url: "dashboard.html"
                });
            }, 1000);
        });
    }

    processWithdrawal(amount, phoneNumber, country, operator) {
        const user = JSON.parse(localStorage.getItem('viva_currentUser'));
        if (!user) {
            return { success: false, message: 'Utilisateur non connecté' };
        }
        
        // Validation du montant
        if (amount < CONFIG.WITHDRAWAL.min) {
            return { 
                success: false, 
                message: `Le montant minimum de retrait est ${CONFIG.WITHDRAWAL.min.toLocaleString()} FCFA` 
            };
        }

        if (amount > CONFIG.WITHDRAWAL.max) {
            return { 
                success: false, 
                message: `Le montant maximum de retrait est ${CONFIG.WITHDRAWAL.max.toLocaleString()} FCFA` 
            };
        }

        // Validation du pays
        if (!CONFIG.COUNTRIES.includes(country)) {
            return { 
                success: false, 
                message: 'Votre pays n\'est pas éligible pour les retraits' 
            };
        }

        // Validation de l'opérateur
        if (!CONFIG.OPERATORS.includes(operator)) {
            return { 
                success: false, 
                message: 'Opérateur non supporté pour les retraits' 
            };
        }

        // Calcul des frais
        const fees = Math.round(amount * CONFIG.WITHDRAWAL.fee);
        const totalAmount = amount + fees;

        // Vérification du solde
        if (user.balance < totalAmount) {
            return { 
                success: false, 
                message: `Solde insuffisant. Disponible: ${user.balance.toLocaleString()} FCFA, Requis: ${totalAmount.toLocaleString()} FCFA` 
            };
        }

        // Vérification des jours de retrait
        if (!this.isWithdrawalTime()) {
            return { 
                success: false, 
                message: `Les retraits sont disponibles du Lundi au Samedi, de ${CONFIG.WITHDRAWAL.hours.start}h à ${CONFIG.WITHDRAWAL.hours.end}h` 
            };
        }

        // Création de la demande de retrait
        const withdrawal = {
            id: 'withdrawal_' + Date.now(),
            userId: user.id,
            userName: user.name,
            phoneNumber: this.formatPhoneNumber(phoneNumber),
            country: country,
            operator: operator,
            amount: amount,
            fees: fees,
            total: totalAmount,
            status: 'pending',
            date: new Date().toISOString()
        };

        // Sauvegarder la demande
        this.saveWithdrawalRequest(withdrawal);

        // Déduire le montant du solde
        user.balance -= totalAmount;
        this.updateUserBalance(user);

        // Enregistrer la transaction
        this.recordTransaction({
            type: 'withdrawal_pending',
            amount: -amount,
            fees: -fees,
            description: `Demande de retrait vers ${phoneNumber} (${operator})`
        });

        return { 
            success: true, 
            message: `✅ Demande de retrait de ${amount.toLocaleString()} FCFA enregistrée. Frais: ${fees.toLocaleString()} FCFA. Traitement sous 24h.`,
            withdrawal: withdrawal
        };
    }

    isWithdrawalTime() {
        const now = new Date();
        const day = now.getDay(); // 0=dimanche, 1=lundi...
        const hour = now.getHours();

        if (!CONFIG.WITHDRAWAL.days.includes(day)) {
            return false;
        }

        if (hour < CONFIG.WITHDRAWAL.hours.start || hour >= CONFIG.WITHDRAWAL.hours.end) {
            return false;
        }

        return true;
    }

    formatPhoneNumber(phone) {
        let cleaned = phone.replace(/\s+/g, '').replace(/[^\d+]/g, '');
        
        if (cleaned.startsWith('0')) {
            cleaned = '+225' + cleaned.substring(1);
        } else if (!cleaned.startsWith('+')) {
            cleaned = '+225' + cleaned;
        }
        
        return cleaned;
    }

    savePendingTransaction(transaction) {
        const pending = JSON.parse(localStorage.getItem('viva_pending_transactions')) || [];
        pending.push(transaction);
        localStorage.setItem('viva_pending_transactions', JSON.stringify(pending));
    }

    saveWithdrawalRequest(withdrawal) {
        const withdrawals = JSON.parse(localStorage.getItem('viva_withdrawals')) || [];
        withdrawals.push(withdrawal);
        localStorage.setItem('viva_withdrawals', JSON.stringify(withdrawals));
    }

    updateUserBalance(user) {
        const users = JSON.parse(localStorage.getItem('viva_users')) || [];
        const userIndex = users.findIndex(u => u.id === user.id);
        
        if (userIndex !== -1) {
            users[userIndex] = user;
            localStorage.setItem('viva_users', JSON.stringify(users));
            localStorage.setItem('viva_currentUser', JSON.stringify(user));
        }
    }

    recordTransaction(transactionData) {
        const user = JSON.parse(localStorage.getItem('viva_currentUser'));
        const transaction = {
            id: 'tx_' + Date.now(),
            userId: user.id,
            date: new Date().toISOString(),
            status: 'pending',
            ...transactionData
        };

        const transactions = JSON.parse(localStorage.getItem('viva_transactions')) || [];
        transactions.push(transaction);
        localStorage.setItem('viva_transactions', JSON.stringify(transactions));
    }

    async checkPendingTransactions() {
        const pending = JSON.parse(localStorage.getItem('viva_pending_transactions')) || [];
        const users = JSON.parse(localStorage.getItem('viva_users')) || [];
        
        for (const transaction of pending) {
            if (transaction.status === 'pending') {
                try {
                    const status = await this.checkPaymentStatus(transaction.token);
                    
                    if (status && status.statut && status.data && status.data.statut === 'paid') {
                        const user = users.find(u => u.id === transaction.userId);
                        if (user) {
                            // Créditer le solde
                            user.balance += transaction.amount;
                            this.updateUserBalance(user);
                            
                            // Marquer comme complété
                            transaction.status = 'completed';
                            transaction.completedAt = new Date().toISOString();
                            
                            // Enregistrer la transaction
                            this.recordTransaction({
                                type: 'deposit',
                                amount: transaction.amount,
                                description: `Dépôt via ${transaction.operator}`,
                                status: 'completed'
                            });
                            
                            console.log(`Dépôt confirmé pour ${user.name}: ${transaction.amount} FCFA`);
                        }
                    }
                } catch (error) {
                    console.error('Erreur vérification transaction:', error);
                }
            }
        }
        
        localStorage.setItem('viva_pending_transactions', JSON.stringify(pending));
    }

    async checkPaymentStatus(token) {
        try {
            const response = await fetch(`${this.statusUrl}/${token}`);
            
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }

            const data = await response.json();
            return data;

        } catch (error) {
            console.error('Erreur vérification statut:', error);
            return null;
        }
    }
}

// Initialisation du système de paiement
const paymentSystem = new PaymentSystem();

// Vérifier les transactions en attente toutes les 30 secondes
setInterval(() => {
    paymentSystem.checkPendingTransactions();
}, 30000);

// Vérifier au chargement de la page
document.addEventListener('DOMContentLoaded', function() {
    setTimeout(() => {
        paymentSystem.checkPendingTransactions();
    }, 5000);
});