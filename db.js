// Database Abstraction Layer for Viva-Mining
// Replaces localStorage with Firebase Firestore

const DB = {
    // Collections
    COLLECTIONS: {
        USERS: 'users',
        TRANSACTIONS: 'transactions',
        WITHDRAWALS: 'withdrawals',
        DEPOSITS: 'deposits'
    },

    // --- USER OPERATIONS ---

    async createUser(userData) {
        try {
            await db.collection(this.COLLECTIONS.USERS).doc(userData.id).set(userData);
            return { success: true, user: userData };
        } catch (error) {
            console.error("Error creating user:", error);
            return { success: false, error: error.message };
        }
    },

    async getUser(userId) {
        try {
            const doc = await db.collection(this.COLLECTIONS.USERS).doc(userId).get();
            if (doc.exists) {
                return doc.data();
            } else {
                return null;
            }
        } catch (error) {
            console.error("Error getting user:", error);
            return null;
        }
    },

    async getUserByEmail(email) {
        try {
            const snapshot = await db.collection(this.COLLECTIONS.USERS)
                .where('email', '==', email)
                .limit(1)
                .get();

            if (!snapshot.empty) {
                return snapshot.docs[0].data();
            }
            return null;
        } catch (error) {
            console.error("Error finding user by email:", error);
            return null;
        }
    },

    async getAllUsers() {
        try {
            const snapshot = await db.collection(this.COLLECTIONS.USERS).get();
            return snapshot.docs.map(doc => doc.data());
        } catch (error) {
            console.error("Error getting all users:", error);
            return [];
        }
    },

    async updateUser(userId, updateData) {
        try {
            await db.collection(this.COLLECTIONS.USERS).doc(userId).update(updateData);
            return { success: true };
        } catch (error) {
            console.error("Error updating user:", error);
            return { success: false, error: error.message };
        }
    },

    // --- TRANSACTION OPERATIONS ---

    async createTransaction(transactionData) {
        try {
            await db.collection(this.COLLECTIONS.TRANSACTIONS).doc(transactionData.id).set(transactionData);
            return { success: true };
        } catch (error) {
            console.error("Error creating transaction:", error);
            return { success: false, error: error.message };
        }
    },

    async getUserTransactions(userId) {
        try {
            const snapshot = await db.collection(this.COLLECTIONS.TRANSACTIONS)
                .where('userId', '==', userId)
                .orderBy('date', 'desc')
                .get();
            return snapshot.docs.map(doc => doc.data());
        } catch (error) {
            console.error("Error getting user transactions:", error);
            return [];
        }
    },

    async getAllTransactions() {
        try {
            const snapshot = await db.collection(this.COLLECTIONS.TRANSACTIONS)
                .orderBy('date', 'desc')
                .get();
            return snapshot.docs.map(doc => doc.data());
        } catch (error) {
            console.error("Error getting all transactions:", error);
            return [];
        }
    },

    // --- WITHDRAWAL OPERATIONS ---

    async createWithdrawal(withdrawalData) {
        try {
            await db.collection(this.COLLECTIONS.WITHDRAWALS).doc(withdrawalData.id).set(withdrawalData);
            return { success: true };
        } catch (error) {
            console.error("Error creating withdrawal:", error);
            return { success: false, error: error.message };
        }
    },

    async getWithdrawals(status = null) {
        try {
            let query = db.collection(this.COLLECTIONS.WITHDRAWALS);
            if (status) {
                query = query.where('status', '==', status);
            }
            // Firestore requires an index for ordering by date with a filter.
            // We will sort in memory to avoid index creation requirement for now if possible, or just order if index exists.
            // For simplicity in this demo environment, we'll get all and sort in JS if needed, or just use default order.
            const snapshot = await query.get();
            const withdrawals = snapshot.docs.map(doc => doc.data());
            return withdrawals.sort((a, b) => new Date(b.date) - new Date(a.date));
        } catch (error) {
            console.error("Error getting withdrawals:", error);
            return [];
        }
    },

    async updateWithdrawalStatus(withdrawalId, status, processedBy = 'admin') {
        try {
            const updateData = {
                status: status,
                processedAt: new Date().toISOString(),
                processedBy: processedBy
            };
            await db.collection(this.COLLECTIONS.WITHDRAWALS).doc(withdrawalId).update(updateData);
            return { success: true };
        } catch (error) {
            console.error("Error updating withdrawal:", error);
            return { success: false, error: error.message };
        }
    },

    // --- DEPOSIT OPERATIONS (New Manual System) ---

    async createDepositRequest(depositData) {
        try {
            await db.collection(this.COLLECTIONS.DEPOSITS).doc(depositData.id).set(depositData);
            return { success: true };
        } catch (error) {
            console.error("Error creating deposit request:", error);
            return { success: false, error: error.message };
        }
    },

    async getDeposits(status = null) {
        try {
            let query = db.collection(this.COLLECTIONS.DEPOSITS);
            if (status) {
                query = query.where('status', '==', status);
            }
            const snapshot = await query.get();
            const deposits = snapshot.docs.map(doc => doc.data());
            return deposits.sort((a, b) => new Date(b.date) - new Date(a.date));
        } catch (error) {
            console.error("Error getting deposits:", error);
            return [];
        }
    },

    async updateDepositStatus(depositId, status, processedBy = 'admin') {
        try {
            const updateData = {
                status: status,
                processedAt: new Date().toISOString(),
                processedBy: processedBy
            };
            await db.collection(this.COLLECTIONS.DEPOSITS).doc(depositId).update(updateData);
            return { success: true };
        } catch (error) {
            console.error("Error updating deposit:", error);
            return { success: false, error: error.message };
        }
    },

    // --- REFERRAL UTILS ---

    async getReferrer(referralCode) {
         try {
            const snapshot = await db.collection(this.COLLECTIONS.USERS)
                .where('referralCode', '==', referralCode)
                .limit(1)
                .get();

            if (!snapshot.empty) {
                return snapshot.docs[0].data();
            }
            return null;
        } catch (error) {
            console.error("Error finding referrer:", error);
            return null;
        }
    }
};
