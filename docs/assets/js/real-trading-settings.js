document.addEventListener('DOMContentLoaded', function() {
    const resetBtn = document.getElementById('resetBtn');
    const resetModal = document.getElementById('resetModal');
    const resetCancelBtn = document.getElementById('resetCancelBtn');
    const resetConfirmBtn = document.getElementById('resetConfirmBtn');
    const newCashInput = document.getElementById('newCash');
    const syncSaxoBtn = document.getElementById('syncAlpacaBtn');
    const syncStatus = document.getElementById('syncStatus');
    const loginSaxoBtn = document.getElementById('loginSaxoBtn');
    
    async function checkAuthStatus() {
        try {
            const response = await fetch('/api/auth/saxo/status');
            const data = await response.json();
            return data.authenticated;
        } catch (e) {
            return false;
        }
    }
    
    async function loginToSaxo() {
        try {
            const response = await fetch('/api/auth/saxo/login');
            const data = await response.json();
            if (data.authUrl) {
                window.location.href = data.authUrl;
            }
        } catch (e) {
            console.error('Login error:', e);
        }
    }
    
    if (loginSaxoBtn) {
        loginSaxoBtn.addEventListener('click', loginToSaxo);
    }
    
    syncSaxoBtn.addEventListener('click', async () => {
        const isAuthenticated = await checkAuthStatus();
        if (!isAuthenticated) {
            syncStatus.style.display = 'block';
            syncStatus.style.background = 'rgba(255, 193, 7, 0.1)';
            syncStatus.style.border = '1px solid rgba(255, 193, 7, 0.5)';
            syncStatus.style.color = '#ffc107';
            syncStatus.innerHTML = '⚠️ Du skal logge ind på SaxoBank først. <a href="#" id="loginLink" style="color: var(--accent-cyan); cursor: pointer;">Klik her for at logge ind</a>';
            document.getElementById('loginLink').addEventListener('click', loginToSaxo);
            return;
        }
        
        syncSaxoBtn.disabled = true;
        syncSaxoBtn.textContent = 'Synkroniserer...';
        
        syncStatus.style.display = 'block';
        syncStatus.style.background = 'rgba(59, 130, 246, 0.1)';
        syncStatus.style.border = '1px solid rgba(59, 130, 246, 0.3)';
        syncStatus.style.color = 'var(--text-secondary)';
        syncStatus.textContent = '🔄 Henter data fra SaxoBank...';
        
        try {
            const response = await fetch('/api/real-trading/sync-saxo', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                }
            });
            
            if (!response.ok) {
                const error = await response.json();
                if (error.needs_auth) {
                    syncStatus.innerHTML = '⚠️ Session udløbet. <a href="#" id="loginLink" style="color: var(--accent-cyan); cursor: pointer;">Klik her for at logge ind igen</a>';
                    document.getElementById('loginLink').addEventListener('click', loginToSaxo);
                    throw new Error('Authentication required');
                }
                throw new Error(error.error || 'Failed to sync with SaxoBank');
            }
            
            const result = await response.json();
            
            syncStatus.style.background = 'rgba(16, 185, 129, 0.1)';
            syncStatus.style.border = '1px solid var(--success-color)';
            syncStatus.style.color = 'var(--success-color)';
            syncStatus.textContent = `✅ Synkroniseret! ${result.positions_count} positioner opdateret fra SaxoBank.`;
            
            setTimeout(() => {
                syncSaxoBtn.disabled = false;
                syncSaxoBtn.textContent = 'Sync med SaxoBank';
            }, 3000);
            
        } catch (error) {
            console.error('Error syncing with SaxoBank:', error);
            syncStatus.style.background = 'rgba(255, 68, 68, 0.1)';
            syncStatus.style.border = '1px solid var(--error-color)';
            syncStatus.style.color = 'var(--error-color)';
            if (!syncStatus.innerHTML.includes('loginLink')) {
                syncStatus.textContent = `❌ Sync fejlede: ${error.message}`;
            }
            syncSaxoBtn.disabled = false;
            syncSaxoBtn.textContent = 'Sync med SaxoBank';
        }
    });
    
    syncSaxoBtn.textContent = 'Sync med SaxoBank';
    
    // Open reset modal
    resetBtn.addEventListener('click', () => {
        resetModal.style.display = 'flex';
    });
    
    // Close modal
    function closeModal() {
        resetModal.style.display = 'none';
        newCashInput.value = '10000'; // Reset to default
    }
    
    resetCancelBtn.addEventListener('click', closeModal);
    
    // Close modal on backdrop click
    resetModal.addEventListener('click', (e) => {
        if (e.target === resetModal) {
            closeModal();
        }
    });
    
    // Execute reset
    resetConfirmBtn.addEventListener('click', async () => {
        const newCash = parseFloat(newCashInput.value);
        
        if (!newCash || newCash <= 0) {
            alert('Please enter a valid starting cash balance');
            return;
        }
        
        resetConfirmBtn.disabled = true;
        resetConfirmBtn.textContent = 'Resetting...';
        
        try {
            const response = await fetch('/api/real-trading/reset', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    starting_cash: newCash
                })
            });
            
            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.error || 'Failed to reset Real Trading data');
            }
            
            const result = await response.json();
            
            alert(`✅ Real Trading data has been reset!\n\nNew starting balance: $${newCash.toFixed(2)}\n\nYou will now be redirected to the Performance Overview.`);
            
            // Redirect to Performance Overview (relative path)
            window.location.href = 'real-trading.html';
            
        } catch (error) {
            console.error('Error resetting Real Trading data:', error);
            alert(`❌ Failed to reset: ${error.message}`);
            resetConfirmBtn.disabled = false;
            resetConfirmBtn.textContent = 'Reset Everything';
        }
    });
});
