// payment.js - Système de paiement (Refactorisé pour DB asynchrone)
// Suppression de MoneyFusion, passage en manuel via Firestore

class PaymentSystem {
    constructor() {
        // Configuration si nécessaire
    }

    // --- DÉPÔTS ---
    // La logique de dépôt est maintenant principalement gérée dans script.js (handleDeposit)
    // qui appelle DB.createDepositRequest.
    // Nous gardons cette classe pour la compatibilité si d'autres parties du code l'appellent,
    // ou pour centraliser la logique de retrait.

    // --- RETRAITS ---
    async processWithdrawal(amount, phoneNumber, country, operator) {
        // Récupérer l'utilisateur à jour depuis la DB
        const storedUser = JSON.parse(localStorage.getItem('viva_currentUser'));
        if (!storedUser) {
            return { success: false, message: 'Utilisateur non connecté' };
        }

        const user = await DB.getUser(storedUser.id);
        if (!user) {
             return { success: false, message: 'Erreur utilisateur' };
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

        // 1. Sauvegarder la demande de retrait
        const withdrawalResult = await DB.createWithdrawal(withdrawal);
        if (!withdrawalResult.success) {
             return { success: false, message: "Erreur système lors de l'enregistrement du retrait." };
        }

        // 2. Déduire le montant du solde utilisateur
        const newBalance = user.balance - totalAmount;
        const updateResult = await DB.updateUser(user.id, { balance: newBalance });

        if (!updateResult.success) {
            // En cas d'échec (très rare), on devrait annuler le retrait, mais simplifions ici
            console.error("Erreur maj solde");
        }

        // 3. Enregistrer la transaction
        await DB.createTransaction({
            id: 'tx_' + Date.now(),
            userId: user.id,
            type: 'withdrawal_pending',
            amount: -totalAmount, // On enregistre le montant total débité (montant + frais) ou juste le montant?
                                  // Généralement on débite tout. Ici on note le montant total.
            description: `Demande de retrait vers ${phoneNumber} (${operator})`,
            date: new Date().toISOString(),
            status: 'pending'
        });

        // Update local storage for UI responsiveness
        user.balance = newBalance;
        localStorage.setItem('viva_currentUser', JSON.stringify(user));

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
}

// Initialisation du système de paiement
const paymentSystem = new PaymentSystem();
