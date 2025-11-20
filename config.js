// Configuration Viva-Mining
const CONFIG = {
    // Paramètres de retrait
    WITHDRAWAL: {
        min: 6500,
        max: 1000000,
        fee: 0.12, // 12%
        days: [1, 2, 3, 4, 5, 6], // Lundi à Samedi
        hours: {
            start: 19,
            end: 22
        }
    },

    // Pays éligibles
    COUNTRIES: [
        'Togo', 'Burkina', 'Bénin', 'Niger', 'Mali', 
        'Congo RDC', 'Côte d\'Ivoire', 'Sénégal', 'Cameroun', 'Gabon'
    ],

    // Opérateurs
    OPERATORS: ['MTN', 'Orange', 'Moov', 'Airtel', 'Wave', 'T-money', 'Nita'],

    // Machines de minage - DURÉE 35 JOURS
    MACHINES: [
        { id: 'A1', name: 'Starter Miner', price: 11494, dailyIncome: 500, duration: 35 },
        { id: 'A2', name: 'Basic Miner', price: 22989, dailyIncome: 950, duration: 35 },
        { id: 'A3', name: 'Smart Power', price: 40230, dailyIncome: 1700, duration: 35 },
        { id: 'A4', name: 'Energy Miner', price: 57471, dailyIncome: 2400, duration: 35 },
        { id: 'A5', name: 'Pro Miner', price: 91954, dailyIncome: 3800, duration: 35 },
        { id: 'A6', name: 'Ultra Miner', price: 137931, dailyIncome: 5800, duration: 35 },
        { id: 'A7', name: 'Titan Miner', price: 206897, dailyIncome: 8500, duration: 35 },
        { id: 'A8', name: 'Platinum Miner', price: 275862, dailyIncome: 11500, duration: 35 },
        { id: 'A9', name: 'Diamond Miner', price: 344827, dailyIncome: 14500, duration: 35 },
        { id: 'A10', name: 'Quantum Miner', price: 689655, dailyIncome: 29000, duration: 35 }
    ],

    // Programme de parrainage
    REFERRAL_BONUS: {
        5: 2500,
        10: 5000,
        20: 10000,
        30: 25000,
        40: 30000
    },

    // Compte Admin
    ADMIN: {
        email: 'viva123@gmail.com',
        password: '0123456789'
    },

    // Heure de réinitialisation quotidienne
    RESET_TIME: {
        hour: 0,    // 00h
        minute: 30  // 30min
    }
};