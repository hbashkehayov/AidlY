import { supabase } from '../supabase-config.js';

export class Auth {
    constructor() {
        this.user = null;
        this.authStateListeners = [];
    }

    async init() {
        const { data: { session } } = await supabase.auth.getSession();
        this.user = session?.user || null;
        
        supabase.auth.onAuthStateChange((event, session) => {
            this.user = session?.user || null;
            this.notifyAuthStateListeners(this.user);
        });
        
        return this.user;
    }

    onAuthStateChange(callback) {
        this.authStateListeners.push(callback);
    }

    notifyAuthStateListeners(user) {
        this.authStateListeners.forEach(callback => callback(user));
    }

    async signUp(email, password) {
        try {
            const { data, error } = await supabase.auth.signUp({
                email,
                password,
            });
            
            if (error) throw error;
            return { success: true, data };
        } catch (error) {
            return { success: false, error: error.message };
        }
    }

    async signIn(email, password) {
        try {
            const { data, error } = await supabase.auth.signInWithPassword({
                email,
                password,
            });
            
            if (error) throw error;
            return { success: true, data };
        } catch (error) {
            return { success: false, error: error.message };
        }
    }

    async signOut() {
        try {
            const { error } = await supabase.auth.signOut();
            if (error) throw error;
            return { success: true };
        } catch (error) {
            return { success: false, error: error.message };
        }
    }

    getUser() {
        return this.user;
    }

    renderAuthModal() {
        const modalHTML = `
            <div id="auth-modal" class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 hidden">
                <div class="bg-white rounded-lg p-8 max-w-md w-full mx-4">
                    <div class="flex justify-between items-center mb-6">
                        <h2 id="auth-title" class="text-2xl font-bold text-gray-900">Sign In</h2>
                        <button id="close-auth-modal" class="text-gray-400 hover:text-gray-600">
                            <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path>
                            </svg>
                        </button>
                    </div>
                    
                    <form id="auth-form" class="space-y-4">
                        <div>
                            <label for="auth-email" class="block text-sm font-medium text-gray-700 mb-1">Email</label>
                            <input type="email" id="auth-email" required
                                class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500">
                        </div>
                        
                        <div>
                            <label for="auth-password" class="block text-sm font-medium text-gray-700 mb-1">Password</label>
                            <input type="password" id="auth-password" required minlength="6"
                                class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500">
                        </div>
                        
                        <div id="auth-error" class="text-red-600 text-sm hidden"></div>
                        <div id="auth-success" class="text-green-600 text-sm hidden"></div>
                        
                        <button type="submit" id="auth-submit-btn"
                            class="w-full bg-blue-500 hover:bg-blue-600 text-white font-medium py-2 px-4 rounded-md transition-colors">
                            Sign In
                        </button>
                    </form>
                    
                    <div class="mt-4 text-center">
                        <p class="text-sm text-gray-600">
                            <span id="auth-toggle-text">Don't have an account?</span>
                            <button id="auth-toggle-btn" class="text-blue-500 hover:text-blue-600 font-medium">
                                Sign Up
                            </button>
                        </p>
                    </div>
                </div>
            </div>
        `;
        
        return modalHTML;
    }

    initAuthModal() {
        let isSignUp = false;
        const modal = document.getElementById('auth-modal');
        const form = document.getElementById('auth-form');
        const emailInput = document.getElementById('auth-email');
        const passwordInput = document.getElementById('auth-password');
        const errorDiv = document.getElementById('auth-error');
        const successDiv = document.getElementById('auth-success');
        const submitBtn = document.getElementById('auth-submit-btn');
        const toggleBtn = document.getElementById('auth-toggle-btn');
        const toggleText = document.getElementById('auth-toggle-text');
        const authTitle = document.getElementById('auth-title');
        const closeBtn = document.getElementById('close-auth-modal');

        const showError = (message) => {
            errorDiv.textContent = message;
            errorDiv.classList.remove('hidden');
            successDiv.classList.add('hidden');
        };

        const showSuccess = (message) => {
            successDiv.textContent = message;
            successDiv.classList.remove('hidden');
            errorDiv.classList.add('hidden');
        };

        const clearMessages = () => {
            errorDiv.classList.add('hidden');
            successDiv.classList.add('hidden');
        };

        toggleBtn.addEventListener('click', () => {
            isSignUp = !isSignUp;
            authTitle.textContent = isSignUp ? 'Sign Up' : 'Sign In';
            submitBtn.textContent = isSignUp ? 'Sign Up' : 'Sign In';
            toggleText.textContent = isSignUp ? 'Already have an account?' : "Don't have an account?";
            toggleBtn.textContent = isSignUp ? 'Sign In' : 'Sign Up';
            clearMessages();
        });

        closeBtn.addEventListener('click', () => {
            modal.classList.add('hidden');
            form.reset();
            clearMessages();
        });

        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            clearMessages();
            
            const email = emailInput.value;
            const password = passwordInput.value;
            
            submitBtn.disabled = true;
            submitBtn.textContent = isSignUp ? 'Creating account...' : 'Signing in...';
            
            const result = isSignUp 
                ? await this.signUp(email, password)
                : await this.signIn(email, password);
            
            submitBtn.disabled = false;
            submitBtn.textContent = isSignUp ? 'Sign Up' : 'Sign In';
            
            if (result.success) {
                if (isSignUp) {
                    showSuccess('Account created! Please check your email to verify your account.');
                    setTimeout(() => {
                        isSignUp = false;
                        authTitle.textContent = 'Sign In';
                        submitBtn.textContent = 'Sign In';
                        toggleText.textContent = "Don't have an account?";
                        toggleBtn.textContent = 'Sign Up';
                    }, 2000);
                } else {
                    modal.classList.add('hidden');
                    form.reset();
                }
            } else {
                showError(result.error);
            }
        });

        return {
            show: () => {
                modal.classList.remove('hidden');
                emailInput.focus();
            },
            hide: () => {
                modal.classList.add('hidden');
                form.reset();
                clearMessages();
            }
        };
    }
}

export default Auth;