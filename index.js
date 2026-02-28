class QuranSearchApp {
    constructor() {
        this.dom = {
            searchInput: document.getElementById('searchInput'),
            searchBtn: document.getElementById('searchBtn'),
            resultsStats: document.getElementById('resultsStats'),
            totalResults: document.getElementById('totalResults'),
            totalVerses: document.getElementById('totalVerses'),
            totalSurahs: document.getElementById('totalSurahs'),
            resultsContainer: document.getElementById('resultsContainer'),
            noResults: document.getElementById('noResults'),
            resultsList: document.getElementById('resultsList'),
            paginationContainer: document.getElementById('paginationContainer'),
            loadingSpinner: document.getElementById('loadingSpinner')
        };
        
        this.get = {
            escapeRegex: /[.*+?^${}()|[\]\\]/g,
            escapeReplacer: '\\$&',
            resultsPerPage: 5,
            maxVisiblePages: 5
        };
        
        this.let = {
            currentPage: 1,
            currentQuery: '',
            filteredResults: [],
            totalSurahsCount: 0,
            totalVersesCount: 0,
            totalOccurrences: 0,
            totalPages: 0
        };
        
        // Pre-bound handlers
        this.handlePaginationClick = this.handlePaginationClick.bind(this);
        this.performSearch = this.performSearch.bind(this);
        this.handleKeypress = this.handleKeypress.bind(this);
        
        this.init();
    }

    escapeRegex(str) {
        return str.replace(this.get.escapeRegex, this.get.escapeReplacer);
    }

    init() {
        this.dom.paginationContainer.addEventListener('click', this.handlePaginationClick);
        this.dom.searchBtn.addEventListener('click', this.performSearch);
        this.dom.searchInput.addEventListener('keypress', this.handleKeypress);
        this.updateResultsDisplay();
    }

    handleKeypress(e) {
        if (e.key === 'Enter') this.performSearch();
    }

    handlePaginationClick(e) {
        const btn = e.target.closest('.pagination-btn');
        if (!btn || btn.disabled) return;

        const page = btn.dataset.page;
        
        if (page) {
            this.let.currentPage = parseInt(page);
        } else if (btn.id === 'nextBtn' && this.let.currentPage < this.let.totalPages) {
            this.let.currentPage++;
        } else if (btn.id === 'prevBtn' && this.let.currentPage > 1) {
            this.let.currentPage--;
        }

        this.updateResultsDisplay();
    }

    async performSearch() {
        const input = this.dom.searchInput.value.trim();
        
        if (!input) {
            alert('أدخل كلمة البحث');
            this.dom.searchInput.focus();
            return;
        }

        this.let.currentQuery = convertArNumerals(input).toLowerCase();
        
        // Show spinner
        this.dom.loadingSpinner.style.display = 'block';
        
        this.updateNoMatchDisplay();
        
        await this.searchAndProcess();
        
        this.updateResultsDisplay();
        
        // Hide spinner
        this.dom.loadingSpinner.style.display = 'none';
    }
    
    async searchAndProcess() {
        const ast = lexer(this.let.currentQuery);
        
        const search = new Searcher(ast);
        
        [ this.let.filteredResults, this.let.totalSurahsCount, this.let.totalVersesCount, this.let.totalOccurrences ] = await search.exec();
        
        this.let.totalPages = Math.ceil(this.let.totalVersesCount / this.get.resultsPerPage);
        this.let.currentPage = 1;
        
        if (this.let.totalVersesCount === 0) {
            this.let.currentQuery = '';
            return;
        }
        
        this.let.filteredResults = this.let.filteredResults.map(line => {
            const { surah, verse, text, matches } = line;
            
            const searchPattern = matches.length > 1
                ? matches.map( ({ word, places }) => this.escapeRegex(word) ).join('|')
                : this.escapeRegex(matches[0].word);
            
            const highlightRegex = new RegExp(`(${searchPattern})`, 'gi');
            
            return {
                surah: getSurahNameByNumber(surah),
                verse,
                text,
                highlightedText: text.replace(highlightRegex, '<span class="highlight">$1</span>')
            };
        });
    }
    
    updateResultsDisplay() {
        if (!this.let.currentQuery || this.let.filteredResults.length === 0) {
            this.updateNoMatchDisplay('block');
            this.dom.paginationContainer.innerHTML = '';

            if (this.let.currentQuery && this.let.filteredResults.length === 0) {
                this.dom.noResults.innerHTML = `
                    <i class="fas fa-book-open fa-3x" style="margin-bottom: 20px; color: #e0e6ed;"></i>
                    <p>لم يتم العثور على آيات تحتوي على "${this.let.currentQuery}"</p>
                    <p style="margin-top: 15px; font-size: 0.9rem;">جرب كلمات بحث مختلفة أو تحقق من تهجئة الكلمات.</p>
                `;
            }
            return;
        }
        
        this.updateStatsDisplay();
        
        // Calculate slice indices
        const startIndex = (this.let.currentPage - 1) * this.get.resultsPerPage;
        const endIndex = startIndex + this.get.resultsPerPage;
        const length = this.let.filteredResults.length;
        
        // Build DOM (faster than createElement)
        let html = '';
        for (let i = startIndex; i < endIndex && i < length; i++) {
            const verse = this.let.filteredResults[i];
            html += `
                <div class="result-item">
                    <div class="verse-number" style="position: absolute; bottom: 20px; left: 15px;">${verse.verse}</div>
                    <div class="verse-text">${verse.highlightedText}</div>
                    <div class="verse-info">
                        <div class="surah-name">سورة ${verse.surah}</div>
                    </div>
                </div>
            `;
        }

        this.dom.resultsList.innerHTML = html;
        this.renderPagination();
        this.scrollToResults();
    }
    
    renderPagination() {
        if (this.let.totalPages <= 1) {
            this.dom.paginationContainer.innerHTML = '';
            return;
        }
        
        let startPage = Math.max(1, this.let.currentPage - Math.floor(this.get.maxVisiblePages / 2));
        let endPage = Math.min(this.let.totalPages, startPage + this.get.maxVisiblePages - 1);

        if (endPage - startPage + 1 < this.get.maxVisiblePages) {
            startPage = Math.max(1, endPage - this.get.maxVisiblePages + 1);
        }

        // Build HTML backwards (RTL) using array for efficiency
        const parts = new Array((endPage - startPage + 1) + 2);
        let idx = 0;

        // Next button (appears first in RTL)
        parts[idx++] = `
            <button class="pagination-btn" id="nextBtn" ${this.let.currentPage === this.let.totalPages ? 'disabled' : ''}>
                التالي<i class="fas fa-chevron-left"></i>
            </button>
        `;

        // Page numbers (descending for RTL)
        for (let i = endPage; i >= startPage; i--) {
            const activeClass = i === this.let.currentPage ? 'active' : '';
            parts[idx++] = `<button class="pagination-btn ${activeClass}" data-page="${i}">${i}</button>`;
        }

        // Previous button
        parts[idx++] = `
            <button class="pagination-btn" id="prevBtn" ${this.let.currentPage === 1 ? 'disabled' : ''}>
                <i class="fas fa-chevron-right"></i>السابق
            </button>
        `;

        this.dom.paginationContainer.innerHTML = parts.join('');
    }
    
    scrollToResults() {
        const front = this.dom.resultsStats;
        
        if (window.getComputedStyle(front).display === 'none') {
            window.scrollTo({ top: 0 });
        }
        else {
            front.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    }
    
    updateNoMatchDisplay(res = 'none', stat = 'none') {
        this.dom.noResults.style.display = res;
        this.dom.resultsStats.style.display = stat;
        
        if (stat === 'grid') return;
        
        this.dom.resultsList.innerHTML = '';
    }
    
    updateStatsDisplay() {
        this.dom.totalResults.textContent = this.let.totalOccurrences;
        this.dom.totalVerses.textContent = this.let.totalVersesCount;
        this.dom.totalSurahs.textContent = this.let.totalSurahsCount;
        
        this.updateNoMatchDisplay('none', 'grid');
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => new QuranSearchApp());
} else {
    new QuranSearchApp();
}
