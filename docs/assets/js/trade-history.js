document.addEventListener('DOMContentLoaded', async function() {
    const loadingEl = document.getElementById('realTradeHistoryLoading');
    const emptyEl = document.getElementById('realTradeHistoryEmpty');
    const tableEl = document.getElementById('realTradeHistoryTable');
    const bodyEl = document.getElementById('realTradeHistoryBody');
    const positionFilter = document.getElementById('positionFilter');
    
    // Modal elements
    const modal = document.getElementById('closePositionModal');
    const closeSymbolEl = document.getElementById('closeSymbol');
    const closeQuantitySelect = document.getElementById('closeQuantity');
    const closePriceInput = document.getElementById('closePrice');
    const closeCancelBtn = document.getElementById('closeCancelBtn');
    const closeConfirmBtn = document.getElementById('closeConfirmBtn');
    
    let allTrades = [];
    let openPositions = new Set(); // Set of symbols with open positions
    let portfolioData = null; // Store portfolio data for close functionality
    let currentCloseSymbol = null; // Track which symbol we're closing
    let openTradeRemainingShares = new Map(); // Map of trade ID -> remaining shares for open positions
    
    // Track previous Auto Mode state to detect completion
    let previouslyRunning = false;
    
    // Load portfolio and trades
    try {
        const [portfolioResponse, tradesResponse] = await Promise.all([
            fetch('/api/real-trading/portfolio'),
            fetch('/api/real-trading/trades')  // Using correct endpoint with ID injection
        ]);
        
        if (!tradesResponse.ok) {
            throw new Error('Failed to fetch Real Trading history');
        }
        
        allTrades = await tradesResponse.json();
        
        // Update portfolio stats and get open positions
        if (portfolioResponse.ok) {
            portfolioData = await portfolioResponse.json();
            await updatePortfolioStats(portfolioData);
            
            // Track which symbols have open positions and calculate which specific trades are still open
            if (portfolioData.positions) {
                Object.entries(portfolioData.positions).forEach(([symbol, quantity]) => {
                    if (quantity > 0) {
                        openPositions.add(symbol);
                    }
                });
                
                // Calculate which specific trades contribute to open positions using FIFO
                calculateOpenTrades();
            }
        }
        
        loadingEl.style.display = 'none';
        
        if (allTrades.length === 0) {
            emptyEl.style.display = 'block';
        } else {
            tableEl.style.display = 'block';
            renderTrades(allTrades, positionFilter.value);
        }
        
        // Add filter change listener
        positionFilter.addEventListener('change', () => {
            renderTrades(allTrades, positionFilter.value);
        });
        
    } catch (error) {
        console.error('Error loading Real Trading history:', error);
        loadingEl.innerHTML = `
            <p style="color: var(--error-color);">❌ Failed to load Real Trading history</p>
            <p style="font-size: 0.9rem; margin-top: 0.5rem;">${error.message}</p>
        `;
    }
    
    async function updatePortfolioStats(portfolio) {
        const cash = portfolio.cash || 0;
        let portfolioValue = portfolio.portfolio_value || cash;
        
        // Calculate holdings value using latest prices if not provided
        if (!portfolio.portfolio_value && portfolio.positions && Object.keys(portfolio.positions).length > 0) {
            for (const [symbol, quantity] of Object.entries(portfolio.positions)) {
                const price = await getLatestPrice(symbol);
                if (price) {
                    portfolioValue += price * quantity;
                }
            }
        }
        
        // Format portfolio value with daily change
        let portfolioText = portfolioValue.toFixed(2);
        const pctChange = portfolio.pct_change;
        if (pctChange !== null && pctChange !== undefined) {
            const changeColor = pctChange >= 0 ? '#4caf50' : '#ff5252'; // Green or Red
            const changeSymbol = pctChange >= 0 ? '+' : '';
            portfolioText += ` <span style="color: ${changeColor}; font-weight: 600;">${changeSymbol}${pctChange.toFixed(2)}%</span>`;
        }
        
        document.getElementById('cash-available').textContent = cash.toFixed(2);
        document.getElementById('portfolio-value').innerHTML = portfolioText;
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
    
    function calculateOpenTrades() {
        openTradeRemainingShares.clear();
        
        // Group trades by symbol
        const tradesBySymbol = {};
        allTrades.forEach(trade => {
            if (!tradesBySymbol[trade.symbol]) {
                tradesBySymbol[trade.symbol] = [];
            }
            tradesBySymbol[trade.symbol].push(trade);
        });
        
        // For each symbol with open positions, calculate which buy trades are still open using FIFO
        Object.entries(tradesBySymbol).forEach(([symbol, trades]) => {
            if (!openPositions.has(symbol)) return;
            
            // Sort trades by timestamp to process in order
            const sortedTrades = [...trades].sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
            
            // Track remaining shares from buy trades
            const buyQueue = []; // [{tradeId, remainingShares}]
            
            sortedTrades.forEach(trade => {
                if (trade.action === 'buy') {
                    buyQueue.push({
                        tradeId: trade.id,
                        remainingShares: trade.quantity
                    });
                } else if (trade.action === 'sell') {
                    let sharesToSell = trade.quantity;
                    
                    // Consume buy trades in FIFO order
                    while (sharesToSell > 0 && buyQueue.length > 0) {
                        const oldestBuy = buyQueue[0];
                        
                        if (oldestBuy.remainingShares <= sharesToSell) {
                            // This buy is completely consumed
                            sharesToSell -= oldestBuy.remainingShares;
                            buyQueue.shift();
                        } else {
                            // This buy is partially consumed
                            oldestBuy.remainingShares -= sharesToSell;
                            sharesToSell = 0;
                        }
                    }
                }
            });
            
            // Store remaining shares for open buy trades
            buyQueue.forEach(buy => {
                if (buy.remainingShares > 0) {
                    openTradeRemainingShares.set(buy.tradeId, buy.remainingShares);
                }
            });
        });
    }
    
    function renderTrades(trades, filterMode) {
        bodyEl.innerHTML = '';
        
        // Filter trades based on mode
        let filteredTrades = trades;
        if (filterMode === 'open') {
            // Only show trades that are actually open (have remaining shares)
            filteredTrades = trades.filter(trade => openTradeRemainingShares.has(trade.id));
        }
        
        // Sort trades: open positions first, then by timestamp (newest first)
        filteredTrades.sort((a, b) => {
            const aIsOpen = openTradeRemainingShares.has(a.id);
            const bIsOpen = openTradeRemainingShares.has(b.id);
            
            // Open positions always come first
            if (aIsOpen && !bIsOpen) return -1;
            if (!aIsOpen && bIsOpen) return 1;
            
            // Within same category (both open or both closed), sort by timestamp descending
            return new Date(b.timestamp) - new Date(a.timestamp);
        });
        
        if (filteredTrades.length === 0) {
            const row = document.createElement('tr');
            row.innerHTML = `
                <td colspan="9" style="padding: 2rem; text-align: center; color: var(--text-secondary);">
                    ${filterMode === 'open' ? '🌟 No open positions' : 'No trades found'}
                </td>
            `;
            bodyEl.appendChild(row);
            return;
        }
        
        filteredTrades.forEach(trade => {
            const row = document.createElement('tr');
            
            const actionColor = trade.action === 'buy' ? 'var(--success-color)' : 'var(--error-color)';
            const actionIcon = trade.action === 'buy' ? '📈' : '📉';
            
            // Check if this specific trade contributes to an open position
            const isOpen = openTradeRemainingShares.has(trade.id);
            const remainingShares = openTradeRemainingShares.get(trade.id);
            
            // For open trades, show remaining shares; for closed trades, show original quantity
            const displayQuantity = isOpen && remainingShares ? remainingShares : trade.quantity;
            const total = trade.price * displayQuantity;
            
            // Add visual indicator if this is a partially consumed trade
            const isPartial = isOpen && remainingShares && remainingShares < trade.quantity;
            const quantityDisplay = isPartial 
                ? `${displayQuantity} <span style="color: var(--text-secondary); font-size: 0.85rem;">(of ${trade.quantity})</span>`
                : displayQuantity;
            
            // Discrete highlighting for open positions
            const rowBackground = isOpen ? 'rgba(0, 212, 255, 0.05)' : 'transparent';
            const borderLeft = isOpen ? '3px solid rgba(0, 212, 255, 0.3)' : 'none';
            
            row.style.cssText = `
                border-bottom: 1px solid var(--border-color);
                background: ${rowBackground};
                border-left: ${borderLeft};
                transition: background 0.2s;
                cursor: pointer;
            `;
            
            // Add hover event listeners for price chart tooltip
            row.addEventListener('mouseenter', (e) => {
                row.style.background = 'rgba(0, 212, 255, 0.1)';
                PriceTooltip.show(trade.symbol, e);
            });
            row.addEventListener('mousemove', PriceTooltip.updatePosition);
            row.addEventListener('mouseleave', () => {
                row.style.background = rowBackground;
                PriceTooltip.hide();
            });
            
            // Format agent name: show "saxo" instead of "saxo_sync"
            const displayAgent = trade.agent === 'saxo_sync' ? 'saxo' : (trade.agent === 'alpaca_sync' ? 'alpaca' : trade.agent);
            
            row.innerHTML = `
                <td style="padding: 1rem; color: var(--text-secondary);">${new Date(trade.timestamp).toLocaleString('en-US')}</td>
                <td style="padding: 1rem; color: var(--accent-cyan); font-weight: 500;">${displayAgent}</td>
                <td style="padding: 1rem; color: ${actionColor}; font-weight: 600;">${actionIcon} ${trade.action.toUpperCase()}</td>
                <td style="padding: 1rem; color: var(--text-primary); font-weight: 600;">
                    ${trade.symbol}
                    ${isOpen ? '<span style="margin-left: 0.5rem; font-size: 0.75rem; color: var(--accent-cyan); font-weight: 400;">●</span>' : ''}
                </td>
                <td style="padding: 1rem; text-align: right; color: var(--text-primary);">${trade.price.toFixed(2)}</td>
                <td style="padding: 1rem; text-align: right; color: var(--text-primary);">${quantityDisplay}</td>
                <td style="padding: 1rem; text-align: right; color: var(--text-primary); font-weight: 600;">${total.toFixed(2)}</td>
                <td style="padding: 1rem; color: var(--text-secondary);">${trade.date}</td>
                <td style="padding: 1rem; text-align: center;">
                    ${isOpen ? `<button class="close-position-btn" data-symbol="${trade.symbol}" style="padding: 0.4rem 0.8rem; background: var(--error-color); color: white; border: 1px solid rgba(255,255,255,0.2); border-radius: 6px; cursor: pointer; font-size: 0.85rem; font-weight: 600;">Close</button>` : ''}
                </td>
            `;
            
            bodyEl.appendChild(row);
        });
        
        // Attach event listeners to Close buttons
        document.querySelectorAll('.close-position-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                // Check if button is disabled before opening modal
                if (!btn.disabled) {
                    openCloseModal(btn.dataset.symbol);
                }
            });
        });
    }
    
    // Modal handling functions
    function openCloseModal(symbol) {
        if (!portfolioData || !portfolioData.positions || !portfolioData.positions[symbol]) {
            alert('Error: Cannot find position data');
            return;
        }
        
        currentCloseSymbol = symbol;
        const currentQuantity = portfolioData.positions[symbol];
        
        // Populate modal
        closeSymbolEl.textContent = symbol;
        
        // Populate quantity dropdown
        closeQuantitySelect.innerHTML = '';
        for (let i = currentQuantity; i >= 1; i--) {
            const option = document.createElement('option');
            option.value = i;
            option.textContent = i === currentQuantity ? `${i} shares (All)` : `${i} shares`;
            closeQuantitySelect.appendChild(option);
        }
        
        // Get latest price and pre-fill
        getLatestPrice(symbol).then(price => {
            if (price) {
                closePriceInput.value = price.toFixed(2);
            }
        });
        
        // Show modal
        modal.style.display = 'flex';
    }
    
    function closeModal() {
        modal.style.display = 'none';
        currentCloseSymbol = null;
        closePriceInput.value = '';
    }
    
    async function executeClose() {
        if (!currentCloseSymbol) return;
        
        const quantity = parseInt(closeQuantitySelect.value);
        const price = parseFloat(closePriceInput.value);
        
        if (!price || price <= 0) {
            alert('Please enter a valid sell price');
            return;
        }
        
        // Disable button to prevent double-click
        closeConfirmBtn.disabled = true;
        closeConfirmBtn.textContent = 'Selling...';
        
        try {
            const response = await fetch('/api/real-trading/execute', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    agent: 'manual',
                    action: 'sell',
                    symbol: currentCloseSymbol,
                    quantity: quantity,
                    price: price,
                    date: new Date().toISOString().split('T')[0]
                })
            });
            
            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.error || 'Failed to execute trade');
            }
            
            const result = await response.json();
            
            // Close modal
            closeModal();
            
            // Reload page to show updated data
            window.location.reload();
            
        } catch (error) {
            console.error('Error executing close:', error);
            alert(`Failed to close position: ${error.message}`);
            closeConfirmBtn.disabled = false;
            closeConfirmBtn.textContent = 'Sell';
        }
    }
    
    // Modal event listeners
    closeCancelBtn.addEventListener('click', closeModal);
    closeConfirmBtn.addEventListener('click', executeClose);
    
    // Close modal when clicking outside
    modal.addEventListener('click', (e) => {
        if (e.target === modal) {
            closeModal();
        }
    });
    
    // Poll Auto Mode status to detect completion and auto-refresh portfolio
    async function pollAutoModeStatus() {
        try {
            const response = await fetch('/api/auto-mode/status');
            if (!response.ok) return;
            
            const status = await response.json();
            
            // Detect when execution just finished (was running, now not running)
            if (previouslyRunning && !status.is_running) {
                console.log('Auto execution completed, refreshing portfolio data...');
                // Reload portfolio stats
                const portfolioResponse = await fetch('/api/real-trading/portfolio');
                if (portfolioResponse.ok) {
                    portfolioData = await portfolioResponse.json();
                    await updatePortfolioStats(portfolioData);
                }
                
                // Reload trades
                const tradesResponse = await fetch('/api/real-trading/trades');
                if (tradesResponse.ok) {
                    allTrades = await tradesResponse.json();
                    renderTrades(allTrades, positionFilter.value);
                }
            }
            
            // Update tracking state
            previouslyRunning = status.is_running;
        } catch (error) {
            // Silently fail if auto-mode endpoint unavailable
        }
    }
    
    // Start polling Auto Mode status every 2 seconds
    setInterval(pollAutoModeStatus, 2000);
});
