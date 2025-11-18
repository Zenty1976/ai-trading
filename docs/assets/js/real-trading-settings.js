document.addEventListener('DOMContentLoaded', function() {
    const resetBtn = document.getElementById('resetBtn');
    const resetModal = document.getElementById('resetModal');
    const resetCancelBtn = document.getElementById('resetCancelBtn');
    const resetConfirmBtn = document.getElementById('resetConfirmBtn');
    const newCashInput = document.getElementById('newCash');
    const syncAlpacaBtn = document.getElementById('syncAlpacaBtn');
    const syncStatus = document.getElementById('syncStatus');
    
    // Sync with Alpaca
    syncAlpacaBtn.addEventListener('click', async () => {
        syncAlpacaBtn.disabled = true;
        syncAlpacaBtn.textContent = 'Syncing...';
        
        syncStatus.style.display = 'block';
        syncStatus.style.background = 'rgba(59, 130, 246, 0.1)';
        syncStatus.style.border = '1px solid rgba(59, 130, 246, 0.3)';
        syncStatus.style.color = 'var(--text-secondary)';
        syncStatus.textContent = '🔄 Fetching data from Alpaca Paper Trading...';
        
        try {
            const response = await fetch('/api/real-trading/sync-alpaca', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                }
            });
            
            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.error || 'Failed to sync with Alpaca');
            }
            
            const result = await response.json();
            
            syncStatus.style.background = 'rgba(16, 185, 129, 0.1)';
            syncStatus.style.border = '1px solid var(--success-color)';
            syncStatus.style.color = 'var(--success-color)';
            syncStatus.textContent = `✅ Successfully synced! Imported ${result.trades_imported} trades and ${result.positions_count} positions from Alpaca.`;
            
            setTimeout(() => {
                syncAlpacaBtn.disabled = false;
                syncAlpacaBtn.textContent = 'Sync with Alpaca';
            }, 3000);
            
        } catch (error) {
            console.error('Error syncing with Alpaca:', error);
            syncStatus.style.background = 'rgba(255, 68, 68, 0.1)';
            syncStatus.style.border = '1px solid var(--error-color)';
            syncStatus.style.color = 'var(--error-color)';
            syncStatus.textContent = `❌ Failed to sync: ${error.message}`;
            syncAlpacaBtn.disabled = false;
            syncAlpacaBtn.textContent = 'Sync with Alpaca';
        }
    });
    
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
