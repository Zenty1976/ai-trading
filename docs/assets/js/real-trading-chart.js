// Real Trading Performance Chart
let chartInstance = null;
let isLogScale = false;

// Initialize the page
async function init() {
    showLoading();

    try {
        // Load Real Trading data
        const portfolioData = await loadRealTradingData();
        
        // Store starting capital globally for QQQ normalization
        window.portfolioStartingCapital = portfolioData.startingCapital;
        
        // Load QQQ benchmark data aligned with portfolio timeline
        const portfolioStartDate = portfolioData.history[0].date;
        const portfolioEndDate = portfolioData.history[portfolioData.history.length - 1].date;
        const qqqData = await loadQQQData(portfolioStartDate, portfolioEndDate);
        
        // Update statistics
        updateStats(portfolioData);
        
        // Create chart with both Real Trading and QQQ
        createChart(portfolioData, qqqData);
        
        // Setup event listeners
        setupEventListeners();
        
    } catch (error) {
        console.error('Error initializing performance chart:', error);
        document.getElementById('performanceChart').parentElement.innerHTML = 
            '<div style="text-align: center; padding: 60px; color: #6c757d;">' +
            '<p style="font-size: 18px; margin-bottom: 10px;">⚠️ Error loading data</p>' +
            '<p>' + error.message + '</p>' +
            '</div>';
    } finally {
        hideLoading();
    }
}

// Load Real Trading portfolio and calculate value over time
async function loadRealTradingData() {
    const [portfolio, trades] = await Promise.all([
        fetch('/api/real-trading/portfolio').then(r => r.json()),
        fetch('/api/real-trading/trades').then(r => r.json())
    ]);
    
    // Get starting capital from first trade or use current cash if no trades
    let startingCapital = 10000; // default
    if (trades && trades.length > 0) {
        // Calculate starting capital from first trade
        const firstTrade = trades.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp))[0];
        if (firstTrade.action === 'buy') {
            startingCapital = firstTrade.cash_after + (firstTrade.price * firstTrade.quantity);
        } else {
            startingCapital = firstTrade.cash_after - (firstTrade.price * firstTrade.quantity);
        }
    } else {
        // No trades yet - use current cash from portfolio
        startingCapital = portfolio.cash || 10000;
    }
    
    if (!trades || trades.length === 0) {
        // No trades yet - show starting capital at a reasonable baseline date
        // Use October 1, 2024 as the baseline (start of training period)
        return {
            history: [{
                date: '2024-10-01',
                value: startingCapital,
                cash: startingCapital,
                holdingsValue: 0
            }],
            currentValue: startingCapital,
            return: 0,
            totalTrades: 0,
            cash: portfolio.cash,
            holdings: portfolio.positions || {},
            startingCapital: startingCapital
        };
    }
    
    // Sort trades by timestamp to ensure correct execution order
    trades.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
    
    // Calculate portfolio value over time
    const history = [];
    let cash = startingCapital;
    let holdings = {};
    
    // Get all unique symbols from trades
    const symbols = [...new Set(trades.map(t => t.symbol))];
    
    // Pre-load all price data at once
    const priceCache = {};
    await Promise.all(symbols.map(async (symbol) => {
        try {
            const response = await fetch(`/data/daily_prices_${symbol}.json`);
            if (response.ok) {
                const rawData = await response.json();
                // Parse Alpha Vantage format: extract "Time Series (Daily)" and normalize keys
                const timeSeries = rawData['Time Series (Daily)'] || rawData;
                const normalizedPrices = {};
                
                for (const [date, priceData] of Object.entries(timeSeries)) {
                    // Handle both formats: "1. open" or "open"
                    normalizedPrices[date] = {
                        open: parseFloat(priceData['1. open'] || priceData.open || priceData.Open),
                        close: parseFloat(priceData['4. close'] || priceData.close || priceData.Close),
                        high: parseFloat(priceData['2. high'] || priceData.high || priceData.High),
                        low: parseFloat(priceData['3. low'] || priceData.low || priceData.Low)
                    };
                }
                
                priceCache[symbol] = normalizedPrices;
            } else {
                console.warn(`No price data for ${symbol}`);
                priceCache[symbol] = {};
            }
        } catch (err) {
            console.warn(`Could not load prices for ${symbol}:`, err);
            priceCache[symbol] = {};
        }
    }));
    
    // Helper to get price with carry-forward logic
    const lastKnownPrices = {};
    
    function getPrice(symbol, date) {
        const prices = priceCache[symbol];
        if (!prices) return null;
        
        // Try to get price for this exact date
        const exactPrice = prices[date]?.open || prices[date]?.close;
        if (exactPrice) {
            lastKnownPrices[symbol] = exactPrice;
            return exactPrice;
        }
        
        // If no price for this date (weekend/holiday), use last known price
        // Only return if we've seen at least one price before (chronological carry-forward)
        return lastKnownPrices[symbol] || null;
    }
    
    // Get unique dates from trades
    const tradeDates = [...new Set(trades.map(t => t.date))].sort();
    
    // Find the last available price date across all symbols
    let lastPriceDate = null;
    for (const prices of Object.values(priceCache)) {
        const dates = Object.keys(prices).sort();
        if (dates.length > 0) {
            const symbolLastDate = dates[dates.length - 1];
            if (!lastPriceDate || symbolLastDate > lastPriceDate) {
                lastPriceDate = symbolLastDate;
            }
        }
    }
    
    // Get all dates from first trade to last available price date (or 30 days after last trade)
    const startDate = new Date(tradeDates[0]);
    const endDate = lastPriceDate ? new Date(lastPriceDate) : new Date(tradeDates[tradeDates.length - 1]);
    // Add 30 days buffer to show recent performance
    endDate.setDate(endDate.getDate() + 30);
    
    const allDates = [];
    for (let d = new Date(startDate); d <= endDate; d.setDate(d.getDate() + 1)) {
        allDates.push(d.toISOString().split('T')[0]);
    }
    
    // Process each date
    for (const date of allDates) {
        // Apply all trades for this date (already sorted by timestamp)
        const todayTrades = trades.filter(t => t.date === date);
        
        for (const trade of todayTrades) {
            if (trade.action === 'buy') {
                cash -= trade.price * trade.quantity;
                holdings[trade.symbol] = (holdings[trade.symbol] || 0) + trade.quantity;
            } else if (trade.action === 'sell') {
                cash += trade.price * trade.quantity;
                holdings[trade.symbol] = (holdings[trade.symbol] || 0) - trade.quantity;
                if (holdings[trade.symbol] <= 0) {
                    delete holdings[trade.symbol];
                }
            }
        }
        
        // Calculate total value (cash + holdings with carry-forward prices)
        let holdingsValue = 0;
        
        for (const [symbol, quantity] of Object.entries(holdings)) {
            const price = getPrice(symbol, date);
            if (price) {
                holdingsValue += price * quantity;
            }
        }
        
        const totalValue = cash + holdingsValue;
        
        history.push({
            date: date,
            value: totalValue,
            cash: cash,
            holdingsValue: holdingsValue
        });
    }
    
    // Use actual portfolio data for current state (more reliable than calculated)
    const currentCash = portfolio.cash;
    const currentHoldings = portfolio.positions || {};
    
    // Calculate current holdings value using latest prices
    let currentHoldingsValue = 0;
    for (const [symbol, quantity] of Object.entries(currentHoldings)) {
        const prices = priceCache[symbol];
        if (prices) {
            const dates = Object.keys(prices).sort();
            if (dates.length > 0) {
                const latestDate = dates[dates.length - 1];
                const price = prices[latestDate]?.close || prices[latestDate]?.open;
                if (price) {
                    currentHoldingsValue += price * quantity;
                }
            }
        }
    }
    
    const currentValue = currentCash + currentHoldingsValue;
    const returnPercent = ((currentValue - startingCapital) / startingCapital) * 100;
    
    return {
        history: history,
        currentValue: currentValue,
        return: returnPercent,
        totalTrades: trades.length,
        cash: currentCash,
        holdings: currentHoldings,
        startingCapital: startingCapital
    };
}

// Load QQQ benchmark data aligned with portfolio timeline
async function loadQQQData(portfolioStartDate, portfolioEndDate) {
    try {
        const response = await fetch('/data/Adaily_prices_QQQ.json');
        if (!response.ok) {
            console.warn('QQQ data not found');
            return null;
        }
        
        const prices = await response.json();
        const allDates = Object.keys(prices).sort();
        
        if (allDates.length === 0) {
            console.warn('No QQQ data available');
            return null;
        }
        
        // Filter QQQ dates to match portfolio timeline
        const filteredDates = allDates.filter(date => 
            date >= portfolioStartDate && date <= portfolioEndDate
        );
        
        if (filteredDates.length === 0) {
            console.warn(`No QQQ data for portfolio period ${portfolioStartDate} to ${portfolioEndDate}`);
            // If no exact match, try to get data from start date onwards
            const extendedDates = allDates.filter(date => date >= portfolioStartDate);
            
            if (extendedDates.length === 0) {
                console.warn('No QQQ data available for any date after', portfolioStartDate);
                return null;
            }
            
            // Use extended date range
            filteredDates.push(...extendedDates);
        }
        
        // Find the starting price (use portfolio start date or closest available)
        let startPrice = null;
        let startDate = null;
        for (const date of filteredDates) {
            if (date >= portfolioStartDate) {
                startPrice = prices[date].open || prices[date].close;
                startDate = date;
                break;
            }
        }
        
        if (!startPrice) {
            console.warn('Could not find QQQ start price for portfolio timeline');
            return null;
        }
        
        // Normalize to start at same value as portfolio starting capital
        const history = filteredDates.map(date => {
            const price = prices[date].open || prices[date].close;
            const value = (price / startPrice) * (window.portfolioStartingCapital || 10000);
            return { date, value };
        });
        
        const startingCapital = window.portfolioStartingCapital || 10000;
        const currentValue = history[history.length - 1].value;
        const returnPercent = ((currentValue - startingCapital) / startingCapital) * 100;
        
        return {
            history: history,
            currentValue: currentValue,
            return: returnPercent
        };
    } catch (error) {
        console.warn('Could not load QQQ data:', error);
        return null;
    }
}

// Update statistics cards
function updateStats(portfolioData) {
    document.getElementById('portfolio-value').textContent = 
        '$' + portfolioData.currentValue.toFixed(2);
    
    const returnEl = document.getElementById('total-return');
    returnEl.textContent = portfolioData.return.toFixed(2) + '%';
    returnEl.style.color = portfolioData.return >= 0 ? 'var(--success-color)' : 'var(--error-color)';
    
    document.getElementById('total-trades').textContent = portfolioData.totalTrades;
    document.getElementById('cash-available').textContent = '$' + portfolioData.cash.toFixed(2);
}

// Create the performance chart
function createChart(portfolioData, qqqData) {
    const ctx = document.getElementById('performanceChart').getContext('2d');
    
    // Prepare datasets
    const datasets = [];
    
    // Real Trading Portfolio
    datasets.push({
        label: 'Real Trading Portfolio',
        data: portfolioData.history.map(h => ({ x: h.date, y: h.value })),
        borderColor: '#00ffcc',
        backgroundColor: 'rgba(0, 255, 204, 0.1)',
        borderWidth: 3,
        pointRadius: 0,
        pointHoverRadius: 6,
        tension: 0.1,
        fill: true
    });
    
    // QQQ Benchmark (if available)
    if (qqqData) {
        datasets.push({
            label: 'QQQ (Market Benchmark)',
            data: qqqData.history.map(h => ({ x: h.date, y: h.value })),
            borderColor: '#888888',
            backgroundColor: 'rgba(136, 136, 136, 0.05)',
            borderWidth: 2,
            pointRadius: 0,
            pointHoverRadius: 6,
            tension: 0.1,
            fill: false,
            borderDash: [5, 5]
        });
    }
    
    // Create chart
    chartInstance = new Chart(ctx, {
        type: 'line',
        data: { datasets },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: {
                intersect: false,
                mode: 'index'
            },
            plugins: {
                legend: {
                    display: true,
                    position: 'top',
                    labels: {
                        color: '#ffffff',
                        font: {
                            size: 14,
                            weight: '500'
                        },
                        usePointStyle: true,
                        padding: 20
                    }
                },
                tooltip: {
                    backgroundColor: 'rgba(26, 34, 56, 0.95)',
                    titleColor: '#00ffcc',
                    bodyColor: '#ffffff',
                    borderColor: '#2d3748',
                    borderWidth: 1,
                    padding: 12,
                    displayColors: true,
                    callbacks: {
                        label: function(context) {
                            const value = context.parsed.y;
                            const initialValue = window.portfolioStartingCapital || 10000;
                            const returnPercent = ((value - initialValue) / initialValue * 100).toFixed(2);
                            return `${context.dataset.label}: $${value.toFixed(2)} (${returnPercent}%)`;
                        }
                    }
                }
            },
            scales: {
                x: {
                    type: 'time',
                    time: {
                        unit: 'day',
                        displayFormats: {
                            day: 'MMM d'
                        }
                    },
                    grid: {
                        color: 'rgba(255, 255, 255, 0.05)',
                        drawBorder: false
                    },
                    ticks: {
                        color: '#a0aec0',
                        font: {
                            size: 12
                        }
                    }
                },
                y: {
                    type: isLogScale ? 'logarithmic' : 'linear',
                    beginAtZero: false,
                    grid: {
                        color: 'rgba(255, 255, 255, 0.05)',
                        drawBorder: false
                    },
                    ticks: {
                        color: '#a0aec0',
                        font: {
                            size: 12
                        },
                        callback: function(value) {
                            return '$' + value.toFixed(0);
                        }
                    }
                }
            }
        }
    });
}

// Setup event listeners
function setupEventListeners() {
    const toggleLogBtn = document.getElementById('toggle-log');
    
    if (toggleLogBtn) {
        toggleLogBtn.addEventListener('click', () => {
            isLogScale = !isLogScale;
            toggleLogBtn.textContent = isLogScale ? 'Logarithmic Scale' : 'Linear Scale';
            
            if (chartInstance) {
                chartInstance.options.scales.y.type = isLogScale ? 'logarithmic' : 'linear';
                chartInstance.update();
            }
        });
    }
}

// Show loading overlay
function showLoading() {
    const overlay = document.getElementById('loadingOverlay');
    if (overlay) overlay.style.display = 'flex';
}

// Hide loading overlay
function hideLoading() {
    const overlay = document.getElementById('loadingOverlay');
    if (overlay) overlay.style.display = 'none';
}

// Initialize when DOM is ready
document.addEventListener('DOMContentLoaded', init);
