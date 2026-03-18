console.log('Supabase доступен:', typeof supabase !== 'undefined');
console.log('Font Awesome загружен:', document.styleSheets.length > 0 && Array.from(document.styleSheets).some(s => s.href && s.href.includes('font-awesome')));

const SUPABASE_URL = 'https://rmjtbkmcbadkjzwtlson.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJtanRia21jYmFka2p6d3Rsc29uIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzI5OTM5MzgsImV4cCI6MjA4ODU2OTkzOH0.DAJmAcuJSwJ-hh_8F4wqLebswkQnkLRYXmTY5XAYeOk';
const SPOONACULAR_KEY = '6cb231a0475c4465bdae1ab598e42eb8';

const { createClient } = supabase;
const supabaseClient = createClient(SUPABASE_URL, SUPABASE_KEY);

class FoodDiaryApp {
    constructor() {
        this.currentUser = null;
        this.currentDate = new Date().toISOString().split('T')[0];
        this.selectedDate = this.currentDate;
        this.charts = {};
        this.fridgeItems = [];
        this.fridgeSearchTerm = '';
        this.fridgeTypeFilter = 'all';
        this.resetToken = null;
        this.init();
    }

    async init() {
        this.setupEventListeners();
        this.checkAuth();
        this.updateDateDisplay();
        this.handlePasswordResetHash();
    }

    setupEventListeners() {
        document.getElementById('register-btn').addEventListener('click', () => this.showScreen('register-screen'));
        document.getElementById('login-btn').addEventListener('click', () => this.showScreen('login-screen'));
        document.getElementById('back-from-register').addEventListener('click', () => this.showScreen('welcome-screen'));
        document.getElementById('back-from-login').addEventListener('click', () => this.showScreen('welcome-screen'));
        document.getElementById('back-from-reset').addEventListener('click', () => this.showScreen('login-screen'));
        document.getElementById('go-to-register').addEventListener('click', (e) => {
            e.preventDefault();
            this.showScreen('register-screen');
        });

        document.getElementById('register-form').addEventListener('submit', (e) => this.handleRegister(e));
        document.getElementById('login-form').addEventListener('submit', (e) => this.handleLogin(e));
        document.getElementById('reset-password-form').addEventListener('submit', (e) => this.handleResetPassword(e));

        document.getElementById('logout-btn').addEventListener('click', () => this.logout());

        document.getElementById('menu-toggle').addEventListener('click', () => this.toggleSidebar());
        document.querySelectorAll('.menu-item').forEach(item => {
            item.addEventListener('click', (e) => {
                const screen = e.currentTarget.dataset.screen;
                this.showAppScreen(screen);
                document.querySelector('.menu-item.active')?.classList.remove('active');
                e.currentTarget.classList.add('active');
                this.closeSidebar();
            });
        });

        const overlay = document.getElementById('sidebar-overlay');
        if (overlay) {
            overlay.addEventListener('click', () => this.closeSidebar());
        }

        document.getElementById('quick-add-meal').addEventListener('click', () => this.showModal('add-meal-modal'));
        document.getElementById('quick-check-fridge').addEventListener('click', () => this.findRecipesFromFridge());
        document.getElementById('quick-water').addEventListener('click', () => this.showModal('water-modal'));

        document.getElementById('add-meal-btn').addEventListener('click', () => this.showModal('add-meal-modal'));
        document.getElementById('prev-day').addEventListener('click', () => this.changeDate(-1));
        document.getElementById('next-day').addEventListener('click', () => this.changeDate(1));

        document.getElementById('add-fridge-item').addEventListener('click', () => this.showModal('add-fridge-item-modal'));
        document.getElementById('find-recipes-btn').addEventListener('click', () => this.findRecipesFromFridge());
        document.getElementById('fridge-search').addEventListener('input', (e) => {
            this.fridgeSearchTerm = e.target.value;
            this.filterFridgeItemsThrottled();
        });
        document.querySelectorAll('.filter-btn[data-filter]').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const filter = e.currentTarget.dataset.filter;
                this.filterFridgeItemsByType(filter);
            });
        });

        // Делегирование удаления продуктов в холодильнике (работает и на мобильных)
        document.getElementById('fridge-items').addEventListener('click', (e) => {
            const deleteBtn = e.target.closest('.btn-icon.delete');
            if (deleteBtn) {
                const id = deleteBtn.dataset.id;
                if (id && confirm('Удалить этот продукт?')) {
                    this.deleteFridgeItem(id);
                }
            }
        });

        document.getElementById('search-recipes-btn').addEventListener('click', () => this.searchRecipesByIngredients());

        document.getElementById('forgot-password').addEventListener('click', (e) => {
            e.preventDefault();
            this.forgotPassword();
        });

        document.querySelectorAll('.close-modal').forEach(btn => {
            btn.addEventListener('click', () => this.closeAllModals());
        });

        document.getElementById('meal-form').addEventListener('submit', (e) => this.handleAddMeal(e));
        document.getElementById('fridge-item-form').addEventListener('submit', (e) => this.handleAddFridgeItem(e));

        document.querySelectorAll('.water-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const amount = parseInt(e.currentTarget.dataset.amount);
                this.addWater(amount);
            });
        });
        document.getElementById('reset-water').addEventListener('click', () => this.resetWater());

        document.getElementById('add-weight-btn').addEventListener('click', () => this.addWeight());
        document.getElementById('reset-data-btn').addEventListener('click', () => this.resetData());

        document.querySelectorAll('.modal').forEach(modal => {
            modal.addEventListener('click', (e) => {
                if (e.target === modal) this.closeAllModals();
            });
        });
    }

    setButtonLoading(button, isLoading) {
        if (!button) return;
        if (isLoading) {
            button.dataset.originalText = button.innerHTML;
            button.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Загрузка...';
            button.disabled = true;
        } else {
            button.innerHTML = button.dataset.originalText || button.innerHTML;
            button.disabled = false;
        }
    }

    throttle(func, limit) {
        let inThrottle;
        return (...args) => {
            if (!inThrottle) {
                func.apply(this, args);
                inThrottle = true;
                setTimeout(() => inThrottle = false, limit);
            }
        };
    }

    toggleSidebar() {
        const sidebar = document.getElementById('sidebar');
        const overlay = document.getElementById('sidebar-overlay');
        sidebar.classList.toggle('active');
        if (overlay) {
            overlay.classList.toggle('active', sidebar.classList.contains('active'));
        }
    }

    closeSidebar() {
        const sidebar = document.getElementById('sidebar');
        const overlay = document.getElementById('sidebar-overlay');
        sidebar.classList.remove('active');
        if (overlay) {
            overlay.classList.remove('active');
        }
    }

    async forgotPassword() {
        const email = prompt('Введите ваш email для восстановления пароля:');
        if (!email) return;

        try {
            const { error } = await supabaseClient.auth.resetPasswordForEmail(email, {
                redirectTo: window.location.origin,
            });
            if (error) throw error;
            this.showNotification('Письмо для сброса пароля отправлено на ' + email, 'success');
        } catch (error) {
            this.showNotification(error.message, 'error');
        }
    }

    handlePasswordResetHash() {
        const hash = window.location.hash;
        if (hash && hash.includes('type=recovery')) {
            // Извлекаем access_token из хэша
            const params = new URLSearchParams(hash.substring(1));
            const accessToken = params.get('access_token');
            if (accessToken) {
                // Устанавливаем сессию по токену (supabase автоматически обработает, если мы просто установим hash)
                // Можно также вызвать supabaseClient.auth.setSession
                supabaseClient.auth.setSession({ access_token: accessToken, refresh_token: '' })
                    .then(({ error }) => {
                        if (error) throw error;
                        this.showScreen('reset-password-screen');
                    })
                    .catch(err => {
                        console.error('Ошибка установки сессии:', err);
                        this.showNotification('Ошибка восстановления пароля', 'error');
                    });
            } else {
                this.showScreen('reset-password-screen');
            }
        }
    }

    async handleResetPassword(e) {
        e.preventDefault();
        const btn = e.target.querySelector('button[type="submit"]');
        this.setButtonLoading(btn, true);

        const newPass = document.getElementById('new-password').value;
        const confirm = document.getElementById('confirm-password').value;

        if (newPass !== confirm) {
            this.showNotification('Пароли не совпадают', 'error');
            this.setButtonLoading(btn, false);
            return;
        }

        try {
            const { error } = await supabaseClient.auth.updateUser({ password: newPass });
            if (error) throw error;
            this.showNotification('Пароль успешно изменён', 'success');
            this.showScreen('login-screen');
        } catch (error) {
            this.showNotification(error.message, 'error');
        } finally {
            this.setButtonLoading(btn, false);
        }
    }

    async checkAuth() {
        const { data: { user } } = await supabaseClient.auth.getUser();
        if (user) {
            const { data: profile } = await supabaseClient
                .from('profiles')
                .select('*')
                .eq('id', user.id)
                .single();
            this.currentUser = { ...user, ...profile };
            this.showScreen('main-screen');
            this.loadDashboard();
            if (user.email === 'admin@example.com') {
                document.getElementById('admin-menu-item').style.display = 'flex';
            } else {
                document.getElementById('admin-menu-item').style.display = 'none';
            }
        } else {
            this.currentUser = null;
            this.showScreen('welcome-screen');
        }
    }

    async handleRegister(e) {
        e.preventDefault();
        const btn = e.target.querySelector('button[type="submit"]');
        this.setButtonLoading(btn, true);

        const username = document.getElementById('username').value.trim();
        const email = document.getElementById('email').value.trim();
        const password = document.getElementById('password').value;
        const goal = document.querySelector('input[name="goal"]:checked').value;
        const weight = parseFloat(document.getElementById('weight').value);
        const height = parseFloat(document.getElementById('height').value);
        const activity = parseFloat(document.getElementById('activity').value);
        const preferences = Array.from(document.querySelectorAll('input[name="preferences"]:checked')).map(cb => cb.value);

        if (!username || !email || !password) {
            this.showNotification('Заполните все поля', 'error');
            this.setButtonLoading(btn, false);
            return;
        }
        if (password.length < 6) {
            this.showNotification('Пароль должен быть не менее 6 символов', 'error');
            this.setButtonLoading(btn, false);
            return;
        }

        try {
            const { data, error } = await supabaseClient.auth.signUp({ email, password });
            if (error) throw new Error(error.message);
            if (!data || !data.user) throw new Error('Не удалось создать пользователя');
            const user = data.user;

            const bmr = this.calculateBMR(weight, height, 25, goal === 'weight_loss' ? 'female' : 'male');
            const dailyCalories = Math.round(bmr * activity);
            const { proteinGoal, fatGoal, carbsGoal } = this.calculateMacroGoals(dailyCalories, goal);

            const { error: profileError } = await supabaseClient
                .from('profiles')
                .insert([{
                    id: user.id,
                    username,
                    goal,
                    weight,
                    height,
                    preferences,
                    activity,
                    daily_calories: dailyCalories,
                    protein_goal: proteinGoal,
                    fat_goal: fatGoal,
                    carbs_goal: carbsGoal
                }]);

            if (profileError) throw profileError;

            this.showNotification('Регистрация успешна!', 'success');
            document.getElementById('register-form').reset();

            // Если пользователь сразу авторизован (не требует подтверждения почты) - загружаем его данные
            const { data: { session } } = await supabaseClient.auth.getSession();
            if (session) {
                await this.checkAuth(); // перезагрузит пользователя и перейдёт на главную
            } else {
                this.showScreen('login-screen');
            }
        } catch (error) {
            this.showNotification(error.message, 'error');
        } finally {
            this.setButtonLoading(btn, false);
        }
    }

    async handleLogin(e) {
        e.preventDefault();
        const btn = e.target.querySelector('button[type="submit"]');
        this.setButtonLoading(btn, true);

        const email = document.getElementById('login-email').value;
        const password = document.getElementById('login-password').value;

        try {
            const { error } = await supabaseClient.auth.signInWithPassword({ email, password });
            if (error) throw error;
            // После успешного входа checkAuth подхватит пользователя и переключит экран
            await this.checkAuth();
        } catch (error) {
            this.showNotification(error.message, 'error');
        } finally {
            this.setButtonLoading(btn, false);
        }
    }

    async logout() {
        try {
            await supabaseClient.auth.signOut();
            this.currentUser = null;
            this.showScreen('welcome-screen');
            this.showNotification('Вы вышли из системы', 'success');
        } catch (error) {
            this.showNotification('Ошибка при выходе: ' + error.message, 'error');
        }
    }

    calculateBMR(weight, height, age, gender) {
        if (gender === 'male') {
            return 10 * weight + 6.25 * height - 5 * age + 5;
        } else {
            return 10 * weight + 6.25 * height - 5 * age - 161;
        }
    }

    calculateMacroGoals(calories, goal) {
        let proteinRatio, fatRatio, carbsRatio;
        switch(goal) {
            case 'weight_loss': proteinRatio = 0.35; fatRatio = 0.25; carbsRatio = 0.40; break;
            case 'weight_gain': proteinRatio = 0.30; fatRatio = 0.25; carbsRatio = 0.45; break;
            case 'maintenance': proteinRatio = 0.25; fatRatio = 0.25; carbsRatio = 0.50; break;
            case 'healthy': proteinRatio = 0.30; fatRatio = 0.30; carbsRatio = 0.40; break;
            default: proteinRatio = 0.25; fatRatio = 0.25; carbsRatio = 0.50;
        }
        const proteinGoal = Math.round((calories * proteinRatio) / 4);
        const fatGoal = Math.round((calories * fatRatio) / 9);
        const carbsGoal = Math.round((calories * carbsRatio) / 4);
        return { proteinGoal, fatGoal, carbsGoal };
    }

    showScreen(screenId) {
        document.querySelectorAll('.screen').forEach(s => s.classList.add('hidden'));
        document.getElementById(screenId).classList.remove('hidden');
    }

    async showAppScreen(screenId) {
        document.querySelectorAll('.app-screen').forEach(s => s.classList.add('hidden'));
        document.getElementById(screenId + '-screen').classList.remove('hidden');

        switch (screenId) {
            case 'dashboard': this.loadDashboard(); break;
            case 'diary': this.loadDiaryScreen(); break;
            case 'fridge': this.loadFridgeScreen(); break;
            case 'recipes': break;
            case 'statistics': this.loadStatisticsScreen(); break;
            case 'profile': this.loadProfileScreen(); break;
            case 'admin': this.loadAdminScreen(); break;
        }
    }

    // ========== ДАШБОРД ==========
    async loadDashboard() {
        if (!this.currentUser) return;

        document.getElementById('current-user').textContent = this.currentUser.username;
        document.getElementById('sidebar-username').textContent = this.currentUser.username;
        document.getElementById('welcome-name').textContent = this.currentUser.username;

        const goalText = {
            weight_loss: 'Похудение',
            weight_gain: 'Набор массы',
            maintenance: 'Поддержание веса',
            healthy: 'Здоровое питание'
        }[this.currentUser.goal] || '';

        document.getElementById('user-goal-badge').textContent = goalText;
        document.getElementById('sidebar-goal').textContent = goalText;
        document.getElementById('dashboard-goal').textContent = `Ваша цель: ${goalText}`;
        document.getElementById('profile-goal-badge').textContent = goalText;

        await this.loadTodayData();
        await this.loadRecentMeals();
    }

    async loadTodayData() {
        const { totalCalories, totalProtein, totalFat, totalCarbs } = await this.getDailyData(this.currentDate);

        document.getElementById('today-calories').textContent = totalCalories;
        document.getElementById('calorie-goal').textContent = this.currentUser.daily_calories;
        document.getElementById('today-protein').textContent = totalProtein + 'г';
        document.getElementById('protein-goal').textContent = this.currentUser.protein_goal + 'г';
        document.getElementById('today-fat').textContent = totalFat + 'г';
        document.getElementById('fat-goal').textContent = this.currentUser.fat_goal + 'г';
        document.getElementById('today-carbs').textContent = totalCarbs + 'г';
        document.getElementById('carbs-goal').textContent = this.currentUser.carbs_goal + 'г';

        const caloriesPercent = Math.min((totalCalories / this.currentUser.daily_calories) * 100, 100);
        const proteinPercent = Math.min((totalProtein / this.currentUser.protein_goal) * 100, 100);
        const fatPercent = Math.min((totalFat / this.currentUser.fat_goal) * 100, 100);
        const carbsPercent = Math.min((totalCarbs / this.currentUser.carbs_goal) * 100, 100);

        document.getElementById('dashboard-calories-progress').style.width = caloriesPercent + '%';
        document.getElementById('protein-progress').style.width = proteinPercent + '%';
        document.getElementById('fat-progress').style.width = fatPercent + '%';
        document.getElementById('carbs-progress').style.width = carbsPercent + '%';

        document.getElementById('sidebar-calories').textContent = `${totalCalories}/${this.currentUser.daily_calories}`;
        document.getElementById('calories-progress').style.width = caloriesPercent + '%';

        await this.updateWeightProgress();
    }

    async loadRecentMeals() {
        const meals = await this.getMealsForDate(this.currentDate);
        const container = document.getElementById('recent-meals');
        container.innerHTML = '';
        if (meals.length === 0) {
            container.innerHTML = '<p class="empty-state">Сегодня еще не было приемов пищи</p>';
            return;
        }
        meals.slice(0, 5).forEach(meal => {
            const mealElement = document.createElement('div');
            mealElement.className = 'meal-item';
            const mealTypeText = { breakfast: 'Завтрак', lunch: 'Обед', dinner: 'Ужин', snack: 'Перекус' }[meal.type];
            mealElement.innerHTML = `
                <div class="meal-info">
                    <div class="meal-name">${meal.name}</div>
                    <div class="meal-meta">${mealTypeText} • ${meal.portion}г</div>
                </div>
                <div class="meal-calories">${meal.calories} ккал</div>
            `;
            container.appendChild(mealElement);
        });
    }

    async updateWeightProgress() {
        if (!this.currentUser) return;
        const { data } = await supabaseClient
            .from('weights')
            .select('weight')
            .eq('user_id', this.currentUser.id)
            .order('date', { ascending: false })
            .limit(1);
        if (data && data.length > 0) {
            const latest = data[0].weight;
            const initial = this.currentUser.weight;
            const diff = latest - initial;
            let text = '';
            if (this.currentUser.goal === 'weight_loss') {
                text = diff < 0 ? `Потеряно: ${Math.abs(diff).toFixed(1)}кг` : diff > 0 ? `Набрано: ${diff.toFixed(1)}кг` : 'Вес без изменений';
            } else if (this.currentUser.goal === 'weight_gain') {
                text = diff > 0 ? `Набрано: ${diff.toFixed(1)}кг` : diff < 0 ? `Потеряно: ${Math.abs(diff).toFixed(1)}кг` : 'Вес без изменений';
            } else {
                text = `Текущий вес: ${latest}кг`;
            }
            document.getElementById('weight-progress').innerHTML = text;
        }
    }

    // ========== ДНЕВНИК ==========
    async loadDiaryScreen() {
        this.updateDateDisplay();
        await this.loadDiaryData();
    }

    updateDateDisplay() {
        const dateElement = document.getElementById('current-date');
        const today = new Date(this.currentDate);
        const selected = new Date(this.selectedDate);
        if (selected.toDateString() === today.toDateString()) {
            dateElement.textContent = 'Сегодня';
        } else {
            const options = { weekday: 'long', day: 'numeric', month: 'long' };
            dateElement.textContent = selected.toLocaleDateString('ru-RU', options);
        }
    }

    changeDate(days) {
        const date = new Date(this.selectedDate);
        date.setDate(date.getDate() + days);
        this.selectedDate = date.toISOString().split('T')[0];
        this.updateDateDisplay();
        this.loadDiaryData();
    }

    async getDailyData(date) {
        if (!this.currentUser) return { totalCalories:0, totalProtein:0, totalFat:0, totalCarbs:0 };
        const { data } = await supabaseClient
            .from('meals')
            .select('calories, protein, fat, carbs')
            .eq('user_id', this.currentUser.id)
            .eq('date', date);
        let totalCalories = 0, totalProtein = 0, totalFat = 0, totalCarbs = 0;
        if (data) {
            data.forEach(m => {
                totalCalories += m.calories || 0;
                totalProtein += m.protein || 0;
                totalFat += m.fat || 0;
                totalCarbs += m.carbs || 0;
            });
        }
        return { totalCalories, totalProtein, totalFat, totalCarbs };
    }

    async getMealsForDate(date) {
        if (!this.currentUser) return [];
        const { data } = await supabaseClient
            .from('meals')
            .select('*')
            .eq('user_id', this.currentUser.id)
            .eq('date', date)
            .order('created_at');
        return data || [];
    }

    async loadDiaryData() {
        const { totalCalories, totalProtein, totalFat, totalCarbs } = await this.getDailyData(this.selectedDate);
        document.getElementById('diary-calories').textContent = totalCalories;
        document.getElementById('diary-calories-goal').textContent = this.currentUser.daily_calories;
        document.getElementById('diary-protein').textContent = totalProtein;
        document.getElementById('diary-fat').textContent = totalFat;
        document.getElementById('diary-carbs').textContent = totalCarbs;
        await this.loadMealsForDate(this.selectedDate);
    }

    async loadMealsForDate(date) {
        const meals = await this.getMealsForDate(date);
        const container = document.querySelector('.meals-container');
        container.innerHTML = '';
        if (meals.length === 0) {
            container.innerHTML = '<div class="empty-state">Нет записей о приемах пищи за этот день</div>';
            return;
        }

        const grouped = { breakfast: [], lunch: [], dinner: [], snack: [] };
        meals.forEach(m => grouped[m.type].push(m));

        Object.entries(grouped).forEach(([type, typeMeals]) => {
            if (typeMeals.length === 0) return;
            const typeTitle = { breakfast: 'Завтрак', lunch: 'Обед', dinner: 'Ужин', snack: 'Перекусы' }[type];
            let typeCalories = 0, typeProtein = 0, typeFat = 0, typeCarbs = 0;
            const mealsHtml = typeMeals.map(meal => {
                typeCalories += meal.calories;
                typeProtein += meal.protein || 0;
                typeFat += meal.fat || 0;
                typeCarbs += meal.carbs || 0;
                return `
                    <div class="meal-item">
                        <div class="meal-info">
                            <div class="meal-name">${meal.name}</div>
                            <div class="meal-meta">${meal.portion}г${meal.notes ? ' • ' + meal.notes : ''}</div>
                        </div>
                        <div class="meal-calories">${meal.calories} ккал</div>
                    </div>
                `;
            }).join('');

            container.innerHTML += `
                <div class="meal-type-section">
                    <div class="meal-type-header">
                        <h3>${typeTitle}</h3>
                        <div class="meal-type-summary">
                            <span>${typeCalories} ккал</span>
                            ${typeProtein > 0 ? `<span>Б: ${typeProtein.toFixed(1)}г</span>` : ''}
                            ${typeFat > 0 ? `<span>Ж: ${typeFat.toFixed(1)}г</span>` : ''}
                            ${typeCarbs > 0 ? `<span>У: ${typeCarbs.toFixed(1)}г</span>` : ''}
                        </div>
                    </div>
                    <div class="meal-type-meals">${mealsHtml}</div>
                </div>
            `;
        });
    }

    // ========== ХОЛОДИЛЬНИК ==========
    async loadFridgeScreen() {
        await this.loadFridgeItems();
    }

    async loadFridgeItems() {
        if (!this.currentUser) return;
        const { data } = await supabaseClient
            .from('fridge')
            .select('*')
            .eq('user_id', this.currentUser.id)
            .order('created_at');
        this.fridgeItems = data || [];
        this.renderFridgeItems(this.fridgeItems);
        this.applyFridgeFilters();
    }

    renderFridgeItems(items) {
        const container = document.getElementById('fridge-items');
        container.innerHTML = '';
        if (items.length === 0) {
            container.innerHTML = '<div class="empty-state">Холодильник пуст. Добавьте продукты!</div>';
            return;
        }

        const today = new Date();
        today.setHours(0, 0, 0, 0);

        items.forEach(item => {
            const div = document.createElement('div');
            div.className = 'fridge-item';
            let expiring = false;
            let expiryDate = null;

            if (item.expiry_date) {
                expiryDate = new Date(item.expiry_date);
                expiryDate.setHours(0, 0, 0, 0);
                const daysUntilExpiry = Math.ceil((expiryDate - today) / (1000 * 60 * 60 * 24));
                if (daysUntilExpiry <= 2) {
                    div.classList.add('expiring');
                    expiring = true;
                }
            }

            div.dataset.id = item.id;
            div.dataset.name = item.name.toLowerCase();
            div.dataset.expiry = item.expiry_date || '';
            div.dataset.expiring = expiring ? 'true' : 'false';
            div.dataset.category = item.category;

            const categoryText = {
                vegetables: 'Овощи', fruits: 'Фрукты', meat: 'Мясо', fish: 'Рыба',
                dairy: 'Молочные', grains: 'Крупы', other: 'Другое'
            }[item.category] || 'Другое';

            const expiryText = item.expiry_date ? `Срок: ${new Date(item.expiry_date).toLocaleDateString('ru-RU')}` : 'Без срока';

            div.innerHTML = `
                <div class="fridge-item-header">
                    <div class="fridge-item-name">${item.name}</div>
                    <div class="fridge-item-category">${categoryText}</div>
                </div>
                <div class="fridge-item-details">
                    <div class="fridge-item-quantity">${item.quantity} ${item.unit}</div>
                    <div class="fridge-item-expiry">${expiryText}</div>
                </div>
                <div class="fridge-item-actions">
                    <button class="btn-icon delete" data-id="${item.id}"><i class="fas fa-trash"></i></button>
                </div>
            `;
            container.appendChild(div);
        });
    }

    filterFridgeItemsThrottled = this.throttle(this.applyFridgeFilters.bind(this), 150);

    applyFridgeFilters() {
        const items = document.querySelectorAll('.fridge-item');
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        items.forEach(item => {
            let show = true;

            if (this.fridgeSearchTerm) {
                const name = item.dataset.name || '';
                if (!name.includes(this.fridgeSearchTerm.toLowerCase())) {
                    show = false;
                }
            }

            if (show && this.fridgeTypeFilter !== 'all') {
                const expiryStr = item.dataset.expiry;
                const expiring = item.dataset.expiring === 'true';

                if (this.fridgeTypeFilter === 'fresh') {
                    if (expiryStr) {
                        const expiryDate = new Date(expiryStr);
                        expiryDate.setHours(0, 0, 0, 0);
                        if (expiryDate <= today) show = false;
                    }
                } else if (this.fridgeTypeFilter === 'expiring') {
                    if (!expiring) show = false;
                }
            }

            item.style.display = show ? '' : 'none';
        });

        const visibleCount = Array.from(items).filter(item => item.style.display !== 'none').length;
        const container = document.getElementById('fridge-items');
        let emptyMsg = container.querySelector('.empty-filter-message');
        if (visibleCount === 0 && items.length > 0) {
            if (!emptyMsg) {
                emptyMsg = document.createElement('div');
                emptyMsg.className = 'empty-state empty-filter-message';
                emptyMsg.textContent = 'Нет продуктов, соответствующих фильтру';
                container.appendChild(emptyMsg);
            }
        } else if (emptyMsg) {
            emptyMsg.remove();
        }
    }

    filterFridgeItemsByType(filter) {
        this.fridgeTypeFilter = filter;
        document.querySelectorAll('.filter-btn[data-filter]').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.filter === filter);
        });
        this.applyFridgeFilters();
    }

    async deleteFridgeItem(id) {
        // Удаление без дополнительного confirm, так как он уже вызывается в обработчике
        await supabaseClient.from('fridge').delete().eq('id', id);
        this.showNotification('Продукт удален', 'success');
        this.fridgeSearchTerm = '';
        this.fridgeTypeFilter = 'all';
        document.getElementById('fridge-search').value = '';
        document.querySelectorAll('.filter-btn').forEach(btn => btn.classList.remove('active'));
        document.querySelector('.filter-btn[data-filter="all"]').classList.add('active');
        await this.loadFridgeItems();
    }

    // ========== РЕЦЕПТЫ ==========
    async searchRecipesByIngredients() {
        const btn = document.getElementById('search-recipes-btn');
        this.setButtonLoading(btn, true);

        const input = document.getElementById('ingredient-search').value;
        const ingredients = input.split(',').map(i => i.trim().toLowerCase()).filter(i => i);
        if (ingredients.length === 0) {
            this.setButtonLoading(btn, false);
            return;
        }

        const container = document.getElementById('recipe-results');
        container.innerHTML = '<p>🔍 Поиск рецептов...</p>';

        const translateMap = {
            'помидор': 'tomato', 'помидоры': 'tomato', 'томат': 'tomato',
            'говядина': 'beef', 'курица': 'chicken', 'куриное филе': 'chicken',
            'лук': 'onion', 'морковь': 'carrot', 'картофель': 'potato', 'картошка': 'potato',
            'молоко': 'milk', 'яйцо': 'egg', 'яйца': 'egg', 'мука': 'flour',
            'сахар': 'sugar', 'соль': 'salt', 'масло': 'oil', 'оливковое масло': 'olive oil',
            'рис': 'rice', 'гречка': 'buckwheat', 'макароны': 'pasta', 'сыр': 'cheese',
            'творог': 'cottage cheese', 'йогурт': 'yogurt', 'банан': 'banana', 'яблоко': 'apple',
            'апельсин': 'orange', 'лимон': 'lemon', 'чеснок': 'garlic', 'перец': 'pepper',
            'капуста': 'cabbage', 'брокколи': 'broccoli', 'цветная капуста': 'cauliflower',
            'кабачок': 'zucchini', 'баклажан': 'eggplant', 'тыква': 'pumpkin',
            'фасоль': 'beans', 'горох': 'peas', 'грибы': 'mushrooms', 'рыба': 'fish',
            'лосось': 'salmon', 'креветки': 'shrimp', 'свинина': 'pork', 'баранина': 'lamb',
            'утка': 'duck', 'индейка': 'turkey'
        };

        const translated = ingredients.map(ing => translateMap[ing] || ing);
        const ingredientsQuery = translated.join(',');

        try {
            const url = `https://api.spoonacular.com/recipes/findByIngredients?ingredients=${encodeURIComponent(ingredientsQuery)}&number=12&apiKey=${SPOONACULAR_KEY}`;
            const response = await fetch(url);
            if (!response.ok) throw new Error(`HTTP error ${response.status}`);
            const recipes = await response.json();

            if (recipes.length === 0) {
                container.innerHTML = '<p>😕 Рецептов с такими ингредиентами не найдено.</p>';
                return;
            }

            container.innerHTML = '';
            recipes.forEach(recipe => {
                const card = document.createElement('div');
                card.className = 'recipe-card';
                card.innerHTML = `
                    <div class="recipe-image">
                        <img src="${recipe.image}" alt="${recipe.title}" loading="lazy">
                    </div>
                    <div class="recipe-content">
                        <div class="recipe-title">${recipe.title}</div>
                        <div class="recipe-meta">
                            <span>Использовано продуктов: ${recipe.usedIngredientCount}</span>
                            <span>Пропущено: ${recipe.missedIngredientCount}</span>
                        </div>
                        <button class="btn-small view-recipe" data-id="${recipe.id}">Подробнее</button>
                    </div>
                `;
                container.appendChild(card);
            });

            document.querySelectorAll('.view-recipe').forEach(btn => {
                btn.addEventListener('click', async (e) => {
                    const id = e.currentTarget.dataset.id;
                    const recipe = await this.getRecipeDetailsSpoonacular(id);
                    if (recipe) this.showRecipeDetailsSpoonacular(recipe);
                });
            });
        } catch (error) {
            console.error('Ошибка поиска рецептов:', error);
            container.innerHTML = '<p>❌ Ошибка при загрузке рецептов. Проверьте API ключ и интернет.</p>';
        } finally {
            this.setButtonLoading(btn, false);
        }
    }

    async getRecipeDetailsSpoonacular(id) {
        try {
            const url = `https://api.spoonacular.com/recipes/${id}/information?includeNutrition=true&apiKey=${SPOONACULAR_KEY}`;
            const response = await fetch(url);
            if (!response.ok) throw new Error('Network error');
            return await response.json();
        } catch (error) {
            console.error('Ошибка загрузки рецепта:', error);
            this.showNotification('Ошибка загрузки рецепта', 'error');
            return null;
        }
    }

    showRecipeDetailsSpoonacular(recipe) {
        const modal = document.getElementById('recipe-modal');
        document.getElementById('recipe-modal-title').textContent = recipe.title;

        const ingredients = recipe.extendedIngredients.map(ing => `${ing.original}`);
        const instructions = recipe.instructions ? recipe.instructions.replace(/<[^>]*>/g, '').split('\n').filter(s => s.trim()) : [];

        const body = document.querySelector('#recipe-modal .modal-body');
        body.innerHTML = `
            <div class="recipe-details">
                ${recipe.image ? `<img src="${recipe.image}" alt="${recipe.title}" style="width:100%; max-height:300px; object-fit:cover; border-radius:8px;">` : ''}
                <div class="recipe-summary">
                    <span class="summary-item"><i class="fas fa-clock"></i> ${recipe.readyInMinutes || '?'} мин</span>
                    <span class="summary-item"><i class="fas fa-users"></i> ${recipe.servings || '?'} порций</span>
                    <span class="summary-item"><i class="fas fa-fire"></i> ${Math.round(recipe.nutrition?.nutrients?.find(n => n.name === 'Calories')?.amount || 0)} ккал</span>
                </div>
                <div class="recipe-section">
                    <h4><i class="fas fa-list"></i> Ингредиенты</h4>
                    <ul>${ingredients.map(i => `<li>${i}</li>`).join('')}</ul>
                </div>
                ${instructions.length ? `
                    <div class="recipe-section">
                        <h4><i class="fas fa-list-ol"></i> Приготовление</h4>
                        <ol>${instructions.map(s => `<li>${s}</li>`).join('')}</ol>
                    </div>
                ` : ''}
                ${recipe.sourceUrl ? `
                    <div class="recipe-section">
                        <a href="${recipe.sourceUrl}" target="_blank">Оригинальный рецепт</a>
                    </div>
                ` : ''}
            </div>
        `;
        this.showModal('recipe-modal');
    }

    async findRecipesFromFridge() {
        if (!this.currentUser) return;
        const { data: fridge } = await supabaseClient
            .from('fridge')
            .select('name')
            .eq('user_id', this.currentUser.id);
        if (!fridge || fridge.length === 0) {
            this.showNotification('Холодильник пуст', 'warning');
            return;
        }
        const ingredients = fridge.map(i => i.name);
        document.getElementById('ingredient-search').value = ingredients.join(', ');
        this.showAppScreen('recipes');
        await this.searchRecipesByIngredients();
    }

    // ========== СТАТИСТИКА ==========
    async loadStatisticsScreen() {
        if (!this.currentUser) return;

        const endDate = new Date();
        const startDate = new Date();
        startDate.setDate(endDate.getDate() - 6);

        const dates = [];
        for (let d = new Date(startDate); d <= endDate; d.setDate(d.getDate() + 1)) {
            dates.push(new Date(d).toISOString().split('T')[0]);
        }

        const mealsData = await Promise.all(dates.map(date => this.getDailyData(date)));

        const calorieValues = mealsData.map(d => d.totalCalories);
        const labels = dates.map(date => {
            const d = new Date(date);
            return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
        });

        const todayData = await this.getDailyData(this.currentDate);
        const protein = todayData.totalProtein;
        const fat = todayData.totalFat;
        const carbs = todayData.totalCarbs;

        if (this.charts.caloriesChart) this.charts.caloriesChart.destroy();
        if (this.charts.macroChart) this.charts.macroChart.destroy();

        const ctxCalories = document.getElementById('calories-chart').getContext('2d');
        this.charts.caloriesChart = new Chart(ctxCalories, {
            type: 'line',
            data: {
                labels: labels,
                datasets: [{
                    label: 'Калории (ккал)',
                    data: calorieValues,
                    borderColor: '#4CAF50',
                    backgroundColor: 'rgba(76, 175, 80, 0.1)',
                    tension: 0.1,
                    fill: true
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false }
                }
            }
        });

        const ctxMacro = document.getElementById('macro-chart').getContext('2d');
        this.charts.macroChart = new Chart(ctxMacro, {
            type: 'doughnut',
            data: {
                labels: ['Белки', 'Жиры', 'Углеводы'],
                datasets: [{
                    data: [protein, fat, carbs],
                    backgroundColor: ['#4CAF50', '#FF9800', '#2196F3'],
                    borderWidth: 0
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { position: 'bottom' }
                }
            }
        });
    }

    // ========== ВОДА ==========
    async addWater(amount) {
        if (!this.currentUser) return;
        const today = this.currentDate;
        const { data: existing } = await supabaseClient
            .from('water')
            .select('id, amount')
            .eq('user_id', this.currentUser.id)
            .eq('date', today);
        if (existing && existing.length > 0) {
            await supabaseClient
                .from('water')
                .update({ amount: (existing[0].amount || 0) + amount })
                .eq('id', existing[0].id);
        } else {
            await supabaseClient
                .from('water')
                .insert([{ user_id: this.currentUser.id, date: today, amount }]);
        }
        this.updateWaterDisplay();
        this.showNotification(`Добавлено ${amount} мл воды`, 'success');
    }

    async resetWater() {
        if (!this.currentUser) return;
        const today = this.currentDate;
        const { data: existing } = await supabaseClient
            .from('water')
            .select('id')
            .eq('user_id', this.currentUser.id)
            .eq('date', today);
        if (existing && existing.length > 0) {
            await supabaseClient
                .from('water')
                .update({ amount: 0 })
                .eq('id', existing[0].id);
        }
        this.updateWaterDisplay();
        this.showNotification('Счетчик воды сброшен', 'success');
    }

    async updateWaterDisplay() {
        if (!this.currentUser) return;
        const today = this.currentDate;
        const { data } = await supabaseClient
            .from('water')
            .select('amount')
            .eq('user_id', this.currentUser.id)
            .eq('date', today);
        const amount = data && data.length > 0 ? data[0].amount || 0 : 0;
        document.getElementById('water-counter').textContent = amount;
        document.getElementById('water-amount').textContent = amount;
    }

    // ========== ВЕС ==========
    async addWeight() {
        const weight = prompt('Введите ваш текущий вес (кг):');
        if (weight && !isNaN(parseFloat(weight))) {
            await supabaseClient
                .from('weights')
                .insert([{
                    user_id: this.currentUser.id,
                    date: new Date().toISOString().split('T')[0],
                    weight: parseFloat(weight)
                }]);
            this.showNotification('Вес сохранен', 'success');
            this.updateWeightProgress();
        }
    }

    // ========== ПРОФИЛЬ ==========
    async loadProfileScreen() {
        if (!this.currentUser) return;
        document.getElementById('profile-username').textContent = this.currentUser.username;
        document.getElementById('profile-email').textContent = this.currentUser.email;

        const goalText = {
            weight_loss: 'Похудение',
            weight_gain: 'Набор массы',
            maintenance: 'Поддержание веса',
            healthy: 'Здоровое питание'
        }[this.currentUser.goal];
        document.getElementById('profile-detail-goal').textContent = goalText;
        document.getElementById('profile-detail-weight').textContent = `${this.currentUser.weight} кг`;
        document.getElementById('profile-detail-height').textContent = `${this.currentUser.height} см`;
        document.getElementById('profile-detail-calories').textContent = `${this.currentUser.daily_calories} ккал/день`;

        const activityText = {
            '1.2': 'Сидячий образ жизни',
            '1.375': 'Легкая активность',
            '1.55': 'Умеренная активность',
            '1.725': 'Высокая активность',
            '1.9': 'Очень высокая активность'
        }[this.currentUser.activity];
        document.getElementById('profile-detail-activity').textContent = activityText;

        const preferencesText = this.currentUser.preferences.map(p => {
            const map = {
                vegetarian: 'Вегетарианство',
                vegan: 'Веганство',
                gluten_free: 'Без глютена',
                lactose_free: 'Без лактозы',
                low_carb: 'Низкоуглеводное',
                high_protein: 'Высокобелковое'
            };
            return map[p] || p;
        }).join(', ') || 'Нет предпочтений';
        document.getElementById('profile-detail-preferences').textContent = preferencesText;

        const created = new Date(this.currentUser.created_at);
        const days = Math.floor((new Date() - created) / (1000*60*60*24));
        document.getElementById('profile-days').textContent = days;

        const { count: mealsCount } = await supabaseClient
            .from('meals')
            .select('*', { count: 'exact', head: true })
            .eq('user_id', this.currentUser.id);
        document.getElementById('profile-meals').textContent = mealsCount || 0;

        const { count: fridgeCount } = await supabaseClient
            .from('fridge')
            .select('*', { count: 'exact', head: true })
            .eq('user_id', this.currentUser.id);
        document.getElementById('profile-fridge-items').textContent = fridgeCount || 0;
    }

    // ========== СБРОС ДАННЫХ ==========
    async resetData() {
        if (!confirm('Вы уверены? Все ваши данные будут безвозвратно удалены.')) return;

        const tables = ['meals', 'fridge', 'water', 'weights'];
        try {
            await Promise.all(tables.map(table =>
                supabaseClient.from(table).delete().eq('user_id', this.currentUser.id)
            ));
            this.showNotification('Все данные сброшены', 'success');
            this.loadDashboard();
            this.loadFridgeItems();
        } catch (error) {
            console.error('Ошибка при сбросе данных:', error);
            this.showNotification('Ошибка при сбросе: ' + error.message, 'error');
        }
    }

    // ========== АДМИН-ПАНЕЛЬ ==========
    async loadAdminScreen() {
        if (!this.currentUser || this.currentUser.email !== 'admin@example.com') {
            this.showNotification('Доступ запрещён', 'error');
            this.showAppScreen('dashboard');
            return;
        }
        const { data: users } = await supabaseClient
            .from('profiles')
            .select('id, username, email');
        const list = document.getElementById('admin-users-list');
        list.innerHTML = '';
        if (!users) return;
        users.forEach(user => {
            const div = document.createElement('div');
            div.className = 'admin-user-item';
            div.innerHTML = `
                <div><strong>${user.username || 'Без имени'}</strong> (${user.email})</div>
                <button class="btn-warning" data-email="${user.email}">Сбросить пароль</button>
            `;
            list.appendChild(div);
        });
        list.querySelectorAll('button').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                const email = e.target.dataset.email;
                try {
                    await supabaseClient.auth.resetPasswordForEmail(email);
                    this.showNotification(`Письмо для сброса пароля отправлено на ${email}`, 'success');
                } catch (error) {
                    this.showNotification(error.message, 'error');
                }
            });
        });
    }

    // ========== ОБРАБОТЧИКИ ФОРМ ==========
    async handleAddMeal(e) {
        e.preventDefault();
        const btn = e.target.querySelector('button[type="submit"]');
        this.setButtonLoading(btn, true);
        try {
            const meal = {
                user_id: this.currentUser.id,
                date: this.selectedDate,
                type: document.getElementById('meal-type').value,
                name: document.getElementById('meal-name').value,
                calories: parseFloat(document.getElementById('calories').value),
                portion: parseFloat(document.getElementById('portion').value) || 100,
                protein: parseFloat(document.getElementById('protein').value) || 0,
                fat: parseFloat(document.getElementById('fat').value) || 0,
                carbs: parseFloat(document.getElementById('carbs').value) || 0,
                notes: document.getElementById('meal-notes').value,
            };
            await supabaseClient.from('meals').insert([meal]);
            this.closeAllModals();
            this.showNotification('Прием пищи добавлен', 'success');
            if (this.selectedDate === this.currentDate) {
                this.loadTodayData();
                this.loadRecentMeals();
            }
            if (!document.getElementById('diary-screen').classList.contains('hidden')) {
                this.loadDiaryData();
            }
        } catch (error) {
            this.showNotification(error.message, 'error');
        } finally {
            this.setButtonLoading(btn, false);
        }
    }

    async handleAddFridgeItem(e) {
        e.preventDefault();
        const btn = e.target.querySelector('button[type="submit"]');
        this.setButtonLoading(btn, true);
        try {
            const item = {
                user_id: this.currentUser.id,
                name: document.getElementById('product-name').value,
                quantity: parseFloat(document.getElementById('quantity').value),
                unit: document.getElementById('unit').value,
                expiry_date: document.getElementById('expiry-date').value || null,
                category: document.getElementById('category').value,
            };
            await supabaseClient.from('fridge').insert([item]);
            this.closeAllModals();
            this.showNotification('Продукт добавлен в холодильник', 'success');
            this.fridgeSearchTerm = '';
            this.fridgeTypeFilter = 'all';
            document.getElementById('fridge-search').value = '';
            document.querySelectorAll('.filter-btn').forEach(btn => btn.classList.remove('active'));
            document.querySelector('.filter-btn[data-filter="all"]').classList.add('active');
            await this.loadFridgeItems();
        } catch (error) {
            this.showNotification(error.message, 'error');
        } finally {
            this.setButtonLoading(btn, false);
        }
    }

    // ========== УТИЛИТЫ ==========
    showModal(modalId) {
        document.getElementById(modalId).classList.remove('hidden');
    }

    closeAllModals() {
        document.querySelectorAll('.modal').forEach(m => m.classList.add('hidden'));
    }

    showNotification(message, type = 'info') {
        const n = document.getElementById('notification');
        n.textContent = message;
        n.className = `notification ${type}`;
        n.classList.remove('hidden');
        setTimeout(() => n.classList.add('hidden'), 3000);
    }
}

document.addEventListener('DOMContentLoaded', () => {
    window.foodDiaryApp = new FoodDiaryApp();
});