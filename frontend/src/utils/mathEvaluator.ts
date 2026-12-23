/**
 * Evaluates the maths typed into the amount field (e.g. "250 + 120 * 1.05", "4500 / 3", "(10+5)*2").
 *
 * Security: this is a small hand-written parser. Nothing is ever passed to eval() or new Function(),
 * so typed text can never run as code (which also lets the app run under a strict Content-Security-Policy).
 * Supported: numbers, + - * / % ** and parentheses, unary + and -.
 */
const MAX_LENGTH = 200;
const MAX_DEPTH = 40;

type Token = { kind: 'num'; value: number } | { kind: 'op'; value: string };

function tokenize(src: string): Token[] | null {
  const tokens: Token[] = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if ((ch >= '0' && ch <= '9') || ch === '.') {
      let j = i;
      let dots = 0;
      while (j < src.length && ((src[j] >= '0' && src[j] <= '9') || src[j] === '.')) {
        if (src[j] === '.') dots++;
        j++;
      }
      const text = src.slice(i, j);
      if (dots > 1 || text === '.') return null;
      tokens.push({ kind: 'num', value: parseFloat(text) });
      i = j;
      continue;
    }
    if (ch === '*' && src[i + 1] === '*') {
      tokens.push({ kind: 'op', value: '**' });
      i += 2;
      continue;
    }
    if ('+-*/%()'.includes(ch)) {
      tokens.push({ kind: 'op', value: ch });
      i++;
      continue;
    }
    return null; // any other character is rejected
  }
  return tokens;
}

class Parser {
  private pos = 0;
  private depth = 0;
  constructor(private tokens: Token[]) {}

  parse(): number {
    const value = this.expression();
    if (this.pos !== this.tokens.length) throw new Error('unexpected token');
    return value;
  }

  private peekOp(): string | null {
    const t = this.tokens[this.pos];
    return t && t.kind === 'op' ? t.value : null;
  }

  // expression := term (('+' | '-') term)*
  private expression(): number {
    let left = this.term();
    for (let op = this.peekOp(); op === '+' || op === '-'; op = this.peekOp()) {
      this.pos++;
      const right = this.term();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  // term := power (('*' | '/' | '%') power)*
  private term(): number {
    let left = this.power();
    for (let op = this.peekOp(); op === '*' || op === '/' || op === '%'; op = this.peekOp()) {
      this.pos++;
      const right = this.power();
      left = op === '*' ? left * right : op === '/' ? left / right : left % right;
    }
    return left;
  }

  // power := unary ('**' power)?   (right associative)
  private power(): number {
    const base = this.unary();
    if (this.peekOp() === '**') {
      this.pos++;
      return Math.pow(base, this.power());
    }
    return base;
  }

  // unary := ('+' | '-') unary | primary
  private unary(): number {
    const op = this.peekOp();
    if (op === '+' || op === '-') {
      this.pos++;
      if (++this.depth > MAX_DEPTH) throw new Error('too deep');
      const v = this.unary();
      this.depth--;
      return op === '-' ? -v : v;
    }
    return this.primary();
  }

  // primary := number | '(' expression ')'
  private primary(): number {
    const t = this.tokens[this.pos];
    if (!t) throw new Error('unexpected end');
    if (t.kind === 'num') {
      this.pos++;
      return t.value;
    }
    if (t.value === '(') {
      this.pos++;
      if (++this.depth > MAX_DEPTH) throw new Error('too deep');
      const v = this.expression();
      if (this.peekOp() !== ')') throw new Error('missing )');
      this.pos++;
      this.depth--;
      return v;
    }
    throw new Error('unexpected token');
  }
}

export function evaluateMathExpression(expression: string): { isValid: boolean; value: number; formatted: string } {
  if (!expression || expression.trim() === '') {
    return { isValid: false, value: 0, formatted: '0' };
  }
  if (expression.length > MAX_LENGTH) {
    return { isValid: false, value: 0, formatted: expression };
  }

  const sanitized = expression.replace(/,/g, '.').replace(/\s+/g, '');

  // A plain positive number needs no parsing
  if (/^\d+(\.\d+)?$/.test(sanitized)) {
    const val = parseFloat(sanitized);
    return { isValid: true, value: val, formatted: sanitized };
  }

  const tokens = tokenize(sanitized);
  if (tokens) {
    try {
      const result = new Parser(tokens).parse();
      if (typeof result === 'number' && !isNaN(result) && isFinite(result)) {
        const rounded = Math.round(result * 100) / 100;
        return {
          isValid: true,
          value: Math.max(0, rounded),
          formatted: rounded.toString()
        };
      }
    } catch {
      // incomplete or invalid expression while typing
    }
  }

  return { isValid: false, value: 0, formatted: expression };
}
