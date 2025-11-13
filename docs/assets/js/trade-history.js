document.addEventListener('DOMContentLoaded', async function() {
    const loadingEl = document.getElementById('realTradeHistoryLoading');
    const emptyEl = document.getElementById('realTradeHistoryEmpty');
    const tableEl = document.getElementById('realTradeHistoryTable');
    const bodyEl = document.getElementById('realTradeHistoryBody');
    
    // Load portfolio and trades
    try {
        const [portfolioResponse, tradesResponse] = await Promise.all([
            fetch('/api/real-trading/portfolio'),
            fetch('/api/real-trading/trades')
        ]);
        
        if (!tradesResponse.ok) {
            throw new Error('Failed to fetch Real Trading history');
        }
        
        const trades = await tradesResponse.json();
        
        // Update portfolio stats if available
        if (portfolioResponse.ok) {
            const portfolio = await portfolioResponse.json();
            await updatePortfolioStats(portfolio);
        }
        
        loadingEl.style.display = 'none';
        
        if (trades.length === 0) {
            emptyEl.style.display = 'block';
        } else {
            tableEl.style.display = 'block';
            renderTrades(trades);
        }
    } catch (error) {
        console.error('Error loading Real Trading history:', error);
        loadingEl.innerHTML = `
            <p style="color: var(--error-color);">❌ Failed to load Real Trading history</p>
            <p style="font-size: 0.9rem; margin-top: 0.5rem;">${error.message}</p>
        `;
    }
    
    async function updatePortfolioStats(portfolio) {
        const cash = portfolio.cash || 0;
        let portfolioValue = cash;
        
        // Calculate holdings value using latest prices
        if (portfolio.positions && Object.keys(portfolio.positions).length > 0) {
            for (const [symbol, quantity] of Object.entries(portfolio.positions)) {
                const price = await getLatestPrice(symbol);
                if (price) {
                    portfolioValue += price * quantity;
                }
            }
        }
        
        document.getElementById('cash-available').textContent = '$' + cash.toFixed(2);
        document.getElementById('portfolio-value').textContent = '$' + portfolioValue.toFixed(2);
    }
    
    async function getLatestPrice(symbol) {
        try {
            const response = await fetch(`/data/daily_prices_${symbol}.json`);
            if (!response.ok) return null;
            
            const rawData = await response.json();
            const timeSeries = rawData['Time Series (Daily)'] || rawData;
            const dates = Object.keys(timeSeries).sort();
            
            if (dates.length === 0) return null;
            
            const latestDate = dates[dates.length - 1];
            const priceData = timeSeries[latestDate];
            return parseFloat(priceData['4. close'] || priceData.close || priceData.Close);
        } catch (err) {
            console.warn(`Could not get price for ${symbol}:`, err);
            return null;
        }
    }
    
    function renderTrades(trades) {
        bodyEl.innerHTML = '';
        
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
            
            bodyEl.appendChild(row);
        });
    }
});
