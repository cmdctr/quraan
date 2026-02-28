function lexer(input) {
    const
        termPattern = /(?:^| \+ )([^ ]+(?: [ءتعم] -?\d+)*)(?= |$)/g,
        optionPattern = /[ءتعم] \-?\d+/g,
        tokens = input.trim().split(/\s+/).join(' '),
        ast = [];
    let
        termMatch, optionMatch,
        term, symbol,
        option, type, arg,
        options;
    
    while (termMatch = termPattern.exec(tokens)) {
        term = termMatch[1];
        symbol = term.split(' ', 1)[0];
        
        options = [];
        while (optionMatch = optionPattern.exec(term)) {
            option = optionMatch[0];
            type = option.charAt(0);
            arg = parseInt(option.slice(2), 10);
            
            type = replaceTypeChar(type);
            options.push({ type, arg });
        }
        ast.push({ symbol, options });
    }
    return ast;
}

class Searcher {
    constructor(ast) {
        this.ast = ast;
        this.url = 'data.txt';
        this.limit = 6236;
        this.base = 1;
        this.symbols = [ ...new Set(ast.map(term => term.symbol)) ];
        this.textMap = new Map();
        this.matchingLines = []
        this.totalWordsCount = 0,
        this.totalSurahsCount = 0;
    }
    
    async readFile() {
        try {
            const response = await fetch(this.url);
            if (!response.ok) return [];
            const text = await response.text();
            return text.split('\n', this.limit);
        } catch {
            return [];
        }
    }
    
    async exec() {
        await this.matchAllLines();
        return [ this.matchingLines, this.totalSurahsCount, this.matchingLines.length, this.totalWordsCount ];
    }
    
    async matchAllLines() {
        const
            file = await this.readFile(),
            uniqueSurahs = new Set();
        let
            surah, verse, text,
            line, places, matches, words;
        
        file.forEach(line => {
            [ surah, verse, text ] = line.split('|');
            matches = [];
            
            if (verse == 1 && surah != 1) {
                text = text.replace('بسم الله الرحمن الرحيم ', '');
            }
            
            this.createTextMap(surah, verse, text);
            
            if ( this.ast.every(term => this.matchAllOptions(term)) ) {
                words = [...this.textMap.get('matches')];
                words.forEach(word => {
                    places = this.textMap.get(word);
                    matches.push({ word, places });
                    this.totalWordsCount += places.length;
                });
                
                this.matchingLines.push({ surah, verse, text, matches });
                uniqueSurahs.add(surah);
            }
        });
        this.totalSurahsCount = uniqueSurahs.size;
    }
    
    matchAllOptions(term) {
        const
            symbolMap = this.textMap.get(term.symbol) || [],
            occurrences = symbolMap.length,
            options = term.options,
            wordsCount = this.textMap.get('text').split(' ').length,
            versesCount = getSurahLengthByNumber(this.textMap.get('surahNum')),
            verseNum = parseInt(this.textMap.get('verseNum'));
        let option, absArg, isFound;
        
        if (!occurrences && !options.length) return false;
        
        return options.every(option => {
            if (!occurrences) return false;
            
            absArg = Math.abs(option.arg);
            isFound = false;
            
            switch (option.type) {
                case 'c':
                    if (option.arg === 0) return false;
                    isFound = absArg === occurrences;
                    break;
                case 'p':
                    isFound = option.arg === 0
                        ? symbolMap.includes(wordsCount)
                        : symbolMap.includes(absArg);
                    break;
                case 'o':
                    if (option.arg === 0) return false;
                    isFound = this.scanOrder(symbolMap[0] - this.base) === (absArg - 1);
                    break;
                case 'v':
                    isFound = option.arg === 0
                        ? versesCount === verseNum
                        : absArg === verseNum;
                    break;
            }
            return option.arg < 0 ? !isFound : isFound;
        });
    }
    
    createTextMap(surah, verse, text) {
        const words = text.split(/\s+/);
        
        this.textMap.clear();
        this.textMap.set('text', text);
        this.textMap.set('verseNum', verse);
        this.textMap.set('surahNum', surah);
        this.textMap.set('matches', new Set());
        
        words.forEach((word, index) => {
            let found = this.symbols.find(symbol => word.includes(symbol));
            
            if (found) {
                if (!this.textMap.has(found)) {
                    this.textMap.set(found, []);
                }
                this.textMap.get('matches').add(found);
                this.textMap.get(found).push(index + this.base);
            }
        });
    }
    
    scanOrder(stop) {
        const
            words = this.textMap.get('text').split(/\s+/),
            currentSymbol = words[stop];
        
        return words.slice(0, stop).reduce((seen, word, index) => {
            if (word !== currentSymbol && this.symbols.some(symbol => word.includes(symbol))) {
                seen++;
            }
            return seen;
        }, 0);
    }
}

/* ---- helpers ---- */
function convertArNumerals(str) {
    return str.replace(/[٠-٩]/g, digit => String.fromCodePoint(digit.codePointAt(0) - 1632 + 48));
}

function replaceTypeChar(char) {
    const code = char.charCodeAt(0);
    
    return  code === 1569 ? 'v' :
            code === 1578 ? 'o' :
            code === 1593 ? 'c' :
            code === 1605 ? 'p' : '';
}

function getSurahNameByNumber(num) {
    const found = surahs.find(item => item[0] == num);
    return found ? found[1] : '';
}

function getSurahLengthByNumber(num) {
    const found = surahs.find(item => item[0] == num);
    return found ? found[2] : '';
}
