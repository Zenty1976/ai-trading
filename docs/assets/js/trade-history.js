document.addEventListener('DOMContentLoaded', async function() {
    const loadingEl = document.getElementById('tradeHistoryLoading');
    const emptyEl = document.getElementById('tradeHistoryEmpty');
    const tableEl = document.getElementById('tradeHistoryTable');
    const bodyEl = document.getElementById('tradeHistoryBody');
    
    try {
        const response = await fetch('/api/trade-history');
        if (!response.ok) {
            throw new Error('Failed to fetch trade history');
        }
        
        const trades = await response.json();
        
        loadingEl.style.display = 'none';
        
        if (trades.length === 0) {
            emptyEl.style.display = 'block';
        } else {
            tableEl.style.display = 'block';
            renderTrades(trades);
        }
    } catch (error) {
        console.error('Error loading trade history:', error);
        loadingEl.innerHTML = `
            <p style="color: var(--error-color);">❌ Kunne ikke hente transaktionshistorik</p>
            <p style="font-size: 0.9rem; margin-top: 0.5rem;">${error.message}</p>
        `;
    }
    
    function renderTrades(trades) {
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
                <td style="padding: 1rem; color: var(--text-secondary);">${new Date(trade.timestamp).toLocaleString('da-DK')}</td>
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
});
