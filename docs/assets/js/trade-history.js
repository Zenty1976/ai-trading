document.addEventListener('DOMContentLoaded', async function() {
    const loadingEl = document.getElementById('tradeHistoryLoading');
    const emptyEl = document.getElementById('tradeHistoryEmpty');
    const tableEl = document.getElementById('tradeHistoryTable');
    const bodyEl = document.getElementById('tradeHistoryBody');
    
    const realLoadingEl = document.getElementById('realTradeHistoryLoading');
    const realEmptyEl = document.getElementById('realTradeHistoryEmpty');
    const realTableEl = document.getElementById('realTradeHistoryTable');
    const realBodyEl = document.getElementById('realTradeHistoryBody');
    
    const trainingTabBtn = document.getElementById('trainingTabBtn');
    const realTradingTabBtn = document.getElementById('realTradingTabBtn');
    const trainingTab = document.getElementById('trainingTab');
    const realTradingTab = document.getElementById('realTradingTab');
    
    let trainingTrades = [];
    let realTrades = [];
    
    trainingTabBtn.addEventListener('click', () => {
        trainingTabBtn.classList.add('active');
        realTradingTabBtn.classList.remove('active');
        trainingTab.style.display = 'block';
        realTradingTab.style.display = 'none';
    });
    
    realTradingTabBtn.addEventListener('click', () => {
        realTradingTabBtn.classList.add('active');
        trainingTabBtn.classList.remove('active');
        realTradingTab.style.display = 'block';
        trainingTab.style.display = 'none';
    });
    
    try {
        const response = await fetch('/api/trade-history');
        if (!response.ok) {
            throw new Error('Failed to fetch trade history');
        }
        
        trainingTrades = await response.json();
        
        loadingEl.style.display = 'none';
        
        if (trainingTrades.length === 0) {
            emptyEl.style.display = 'block';
        } else {
            tableEl.style.display = 'block';
            renderTrainingTrades(trainingTrades);
        }
    } catch (error) {
        console.error('Error loading training trade history:', error);
        loadingEl.innerHTML = `
            <p style="color: var(--error-color);">❌ Failed to load transaction history</p>
            <p style="font-size: 0.9rem; margin-top: 0.5rem;">${error.message}</p>
        `;
    }
    
    try {
        const response = await fetch('/api/real-trading/trades');
        if (!response.ok) {
            throw new Error('Failed to fetch real trading history');
        }
        
        realTrades = await response.json();
        
        realLoadingEl.style.display = 'none';
        
        if (realTrades.length === 0) {
            realEmptyEl.style.display = 'block';
        } else {
            realTableEl.style.display = 'block';
            renderRealTrades(realTrades);
        }
    } catch (error) {
        console.error('Error loading real trade history:', error);
        realLoadingEl.innerHTML = `
            <p style="color: var(--error-color);">❌ Failed to load Real Trading history</p>
            <p style="font-size: 0.9rem; margin-top: 0.5rem;">${error.message}</p>
        `;
    }
    
    function renderTrainingTrades(trades) {
        bodyEl.innerHTML = '';
        
        trades.forEach(trade => {
            const row = document.createElement('tr');
            row.style.borderBottom = '1px solid var(--border-color)';
            
            const typeColor = trade.type === 'buy' ? 'var(--success-color)' : 'var(--error-color)';
            const typeIcon = trade.type === 'buy' ? '📈' : '📉';
            
            const profitCell = trade.type === 'sell' && trade.profit !== undefined
                ? `<td style="padding: 1rem; text-align: right; color: ${trade.profit >= 0 ? 'var(--success-color)' : 'var(--error-color)'};font-weight: 600;">
                    ${trade.profit >= 0 ? '+' : ''}$${trade.profit.toFixed(2)}
                   </td>`
                : `<td style="padding: 1rem; text-align: right; color: var(--text-secondary);">-</td>`;
            
            row.innerHTML = `
                <td style="padding: 1rem; color: var(--text-secondary);">${new Date(trade.timestamp).toLocaleString('en-US')}</td>
                <td style="padding: 1rem; color: ${typeColor}; font-weight: 600;">${typeIcon} ${trade.type.toUpperCase()}</td>
                <td style="padding: 1rem; color: var(--text-primary); font-weight: 600;">${trade.symbol}</td>
                <td style="padding: 1rem; text-align: right; color: var(--text-primary);">$${trade.price.toFixed(2)}</td>
                <td style="padding: 1rem; text-align: right; color: var(--text-primary);">${trade.quantity}</td>
                <td style="padding: 1rem; text-align: right; color: var(--text-primary); font-weight: 600;">$${(trade.price * trade.quantity).toFixed(2)}</td>
                ${profitCell}
            `;
            
            bodyEl.appendChild(row);
        });
    }
    
    function renderRealTrades(trades) {
        realBodyEl.innerHTML = '';
        
        if (trades.length === 0) {
            realEmptyEl.style.display = 'block';
            realTableEl.style.display = 'none';
            return;
        }
        
        trades.forEach(trade => {
            const row = document.createElement('tr');
            row.style.borderBottom = '1px solid var(--border-color)';
            
            const actionColor = trade.action === 'buy' ? 'var(--success-color)' : 'var(--error-color)';
            const actionIcon = trade.action === 'buy' ? '📈' : '📉';
            
            const total = trade.price * trade.quantity;
            
            row.innerHTML = `
                <td style="padding: 1rem; color: var(--text-secondary);">${new Date(trade.timestamp).toLocaleString('en-US')}</td>
                <td style="padding: 1rem; color: var(--accent-cyan); font-weight: 500;">${trade.agent}</td>
                <td style="padding: 1rem; color: ${actionColor}; font-weight: 600;">${actionIcon} ${trade.action.toUpperCase()}</td>
                <td style="padding: 1rem; color: var(--text-primary); font-weight: 600;">${trade.symbol}</td>
                <td style="padding: 1rem; text-align: right; color: var(--text-primary);">$${trade.price.toFixed(2)}</td>
                <td style="padding: 1rem; text-align: right; color: var(--text-primary);">${trade.quantity}</td>
                <td style="padding: 1rem; text-align: right; color: var(--text-primary); font-weight: 600;">$${total.toFixed(2)}</td>
                <td style="padding: 1rem; color: var(--text-secondary);">${trade.date}</td>
            `;
            
            realBodyEl.appendChild(row);
        });
    }
});
