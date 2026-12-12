import React, { useEffect, useRef, useState } from 'react';
import { Delete, Trash2 } from 'lucide-react';
import { CopyIconButton } from './CopyIconButton';
import {
  evaluateBinaryOperation,
  formatCalculatorNumber,
  type CalcOperator,
} from './utilityDrawerHelpers';
import styles from './CoordinatorUtilityDrawer.module.css';

interface CalcHistoryEntry {
  id: string;
  expression: string;
  result: number;
}

const MAX_HISTORY = 5;

interface SimpleCalculatorToolProps {
  onUse?: () => void;
}

/**
 * Standalone basic calculator for quick coordinator arithmetic.
 */
export const SimpleCalculatorTool: React.FC<SimpleCalculatorToolProps> = ({
  onUse,
}) => {
  const [displayInput, setDisplayInput] = useState('0');
  const [storedValue, setStoredValue] = useState<number | null>(null);
  const [pendingOp, setPendingOp] = useState<CalcOperator | null>(null);
  const [waitingNextOperand, setWaitingNextOperand] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [history, setHistory] = useState<CalcHistoryEntry[]>([]);
  const [pressedKey, setPressedKey] = useState<string | null>(null);
  const calcRootRef = useRef<HTMLDivElement>(null);
  const pressTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (errorMessage && typeof document !== 'undefined') {
      const active = document.activeElement;
      if (!active || active === document.body) {
        calcRootRef.current?.focus({ preventScroll: true });
      }
    }
  }, [errorMessage]);

  useEffect(() => {
    return () => {
      if (pressTimerRef.current !== null) {
        window.clearTimeout(pressTimerRef.current);
      }
    };
  }, []);

  const flashKey = (keyId: string) => {
    setPressedKey(keyId);
    if (pressTimerRef.current !== null) {
      window.clearTimeout(pressTimerRef.current);
    }
    pressTimerRef.current = window.setTimeout(() => setPressedKey(null), 120);
  };

  const clearAll = () => {
    setDisplayInput('0');
    setStoredValue(null);
    setPendingOp(null);
    setWaitingNextOperand(false);
    setErrorMessage(null);
  };

  const inputDigit = (digit: string) => {
    onUse?.();
    setErrorMessage(null);
    if (waitingNextOperand) {
      setDisplayInput(digit);
      setWaitingNextOperand(false);
      return;
    }
    setDisplayInput((prev) => (prev === '0' ? digit : `${prev}${digit}`));
  };

  const inputDecimal = () => {
    setErrorMessage(null);
    if (waitingNextOperand) {
      setDisplayInput('0.');
      setWaitingNextOperand(false);
      return;
    }
    if (!displayInput.includes('.')) {
      setDisplayInput((prev) => `${prev}.`);
    }
  };

  const handleBackspace = () => {
    setErrorMessage(null);
    if (waitingNextOperand) return;
    setDisplayInput((prev) => {
      if (prev.length <= 1 || (prev.length === 2 && prev.startsWith('-'))) {
        return '0';
      }
      return prev.slice(0, -1);
    });
  };

  const toggleSign = () => {
    setErrorMessage(null);
    const num = Number(displayInput);
    if (!Number.isFinite(num) || num === 0) return;
    setDisplayInput(String(-num));
  };

  const applyPercent = () => {
    setErrorMessage(null);
    const num = Number(displayInput);
    if (!Number.isFinite(num)) return;
    const next = Number((num / 100).toPrecision(12));
    setDisplayInput(String(next));
  };

  const chooseOperator = (nextOp: CalcOperator) => {
    setErrorMessage(null);
    const current = Number(displayInput);
    if (!Number.isFinite(current)) return;

    if (storedValue !== null && pendingOp !== null && !waitingNextOperand) {
      const evaluated = evaluateBinaryOperation(storedValue, pendingOp, current);
      if (!evaluated.ok) {
        setErrorMessage(evaluated.error);
        setStoredValue(null);
        setPendingOp(null);
        setWaitingNextOperand(true);
        return;
      }
      setStoredValue(evaluated.value);
      setDisplayInput(String(evaluated.value));
    } else {
      setStoredValue(current);
    }

    setPendingOp(nextOp);
    setWaitingNextOperand(true);
  };

  const evaluateEquals = () => {
    if (storedValue === null || pendingOp === null) return;
    onUse?.();
    const current = Number(displayInput);
    const evaluated = evaluateBinaryOperation(storedValue, pendingOp, current);
    if (!evaluated.ok) {
      setErrorMessage(evaluated.error);
      setStoredValue(null);
      setPendingOp(null);
      setWaitingNextOperand(true);
      return;
    }

    const expression = `${formatCalculatorNumber(storedValue)} ${pendingOp} ${formatCalculatorNumber(current)}`;
    setHistory((prev) => [
      { id: `${Date.now()}-${Math.random()}`, expression, result: evaluated.value },
      ...prev.slice(0, MAX_HISTORY - 1),
    ]);
    setDisplayInput(String(evaluated.value));
    setStoredValue(null);
    setPendingOp(null);
    setWaitingNextOperand(true);
    setErrorMessage(null);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (/^[0-9]$/.test(event.key)) {
      event.preventDefault();
      flashKey(event.key);
      inputDigit(event.key);
    } else if (event.key === '.') {
      event.preventDefault();
      flashKey('.');
      inputDecimal();
    } else if (event.key === '+' || event.key === '=') {
      event.preventDefault();
      flashKey('+');
      chooseOperator('+');
    } else if (event.key === '-') {
      event.preventDefault();
      flashKey('-');
      chooseOperator('-');
    } else if (event.key === '*' || event.key === 'x' || event.key === 'X') {
      event.preventDefault();
      flashKey('×');
      chooseOperator('×');
    } else if (event.key === '/') {
      event.preventDefault();
      flashKey('÷');
      chooseOperator('÷');
    } else if (event.key === '%') {
      event.preventDefault();
      flashKey('%');
      applyPercent();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      flashKey('Enter');
      evaluateEquals();
    } else if (event.key === 'Backspace') {
      event.preventDefault();
      flashKey('Backspace');
      handleBackspace();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      flashKey('C');
      clearAll();
    }
  };

  const expressionPreview =
    storedValue !== null && pendingOp !== null
      ? `${formatCalculatorNumber(storedValue)} ${pendingOp}`
      : '';

  const formattedDisplay = errorMessage
    ? errorMessage
    : displayInput.endsWith('.')
      ? `${formatCalculatorNumber(Number(displayInput.slice(0, -1) || '0'))}.`
      : formatCalculatorNumber(Number(displayInput));

  return (
    <div
      ref={calcRootRef}
      className={styles.calcRoot}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onClick={(event) => {
        if (!(event.target instanceof HTMLElement)) return;
        if (!event.target.closest('button')) {
          calcRootRef.current?.focus({ preventScroll: true });
        }
      }}
      aria-label="Máy tính đơn giản"
    >
      <div className={styles.calcDisplay}>
        <div className={styles.calcExpression} aria-live="off">
          {expressionPreview || '\u00A0'}
        </div>
        <div className={styles.calcValueRow}>
          <CopyIconButton
            text={errorMessage ? '' : displayInput}
            ariaLabel="Sao chép kết quả máy tính"
            disabled={Boolean(errorMessage)}
          />
          <div
            className={`${styles.calcValue} ${errorMessage ? styles.calcValueError : ''}`.trim()}
            role="status"
            aria-live="polite"
          >
            {formattedDisplay}
          </div>
        </div>
      </div>

      <div className={styles.calcKeypad} role="group" aria-label="Bàn phím máy tính">
        <button
          type="button"
          className={`${styles.calcKey} ${styles.calcKeyOp} ${pressedKey === 'C' ? styles.calcKeyPressed : ''}`.trim()}
          onClick={clearAll}
        >
          C
        </button>
        <button
          type="button"
          className={`${styles.calcKey} ${styles.calcKeyOp} ${pressedKey === 'Backspace' ? styles.calcKeyPressed : ''}`.trim()}
          onClick={handleBackspace}
          aria-label="Xóa một ký tự"
        >
          <Delete size={16} aria-hidden="true" />
        </button>
        <button
          type="button"
          className={`${styles.calcKey} ${styles.calcKeyOp} ${pressedKey === '%' ? styles.calcKeyPressed : ''}`.trim()}
          onClick={applyPercent}
        >
          %
        </button>
        <button
          type="button"
          className={`${styles.calcKey} ${styles.calcKeyOp} ${pressedKey === '÷' ? styles.calcKeyPressed : ''}`.trim()}
          onClick={() => chooseOperator('÷')}
        >
          ÷
        </button>

        {['7', '8', '9'].map((d) => (
          <button
            key={d}
            type="button"
            className={`${styles.calcKey} ${pressedKey === d ? styles.calcKeyPressed : ''}`.trim()}
            onClick={() => inputDigit(d)}
          >
            {d}
          </button>
        ))}
        <button
          type="button"
          className={`${styles.calcKey} ${styles.calcKeyOp} ${pressedKey === '×' ? styles.calcKeyPressed : ''}`.trim()}
          onClick={() => chooseOperator('×')}
        >
          ×
        </button>

        {['4', '5', '6'].map((d) => (
          <button
            key={d}
            type="button"
            className={`${styles.calcKey} ${pressedKey === d ? styles.calcKeyPressed : ''}`.trim()}
            onClick={() => inputDigit(d)}
          >
            {d}
          </button>
        ))}
        <button
          type="button"
          className={`${styles.calcKey} ${styles.calcKeyOp} ${pressedKey === '-' ? styles.calcKeyPressed : ''}`.trim()}
          onClick={() => chooseOperator('-')}
        >
          -
        </button>

        {['1', '2', '3'].map((d) => (
          <button
            key={d}
            type="button"
            className={`${styles.calcKey} ${pressedKey === d ? styles.calcKeyPressed : ''}`.trim()}
            onClick={() => inputDigit(d)}
          >
            {d}
          </button>
        ))}
        <button
          type="button"
          className={`${styles.calcKey} ${styles.calcKeyOp} ${pressedKey === '+' ? styles.calcKeyPressed : ''}`.trim()}
          onClick={() => chooseOperator('+')}
        >
          +
        </button>

        <button type="button" className={styles.calcKey} onClick={toggleSign} aria-label="Đổi dấu">
          ±
        </button>
        <button
          type="button"
          className={`${styles.calcKey} ${pressedKey === '0' ? styles.calcKeyPressed : ''}`.trim()}
          onClick={() => inputDigit('0')}
        >
          0
        </button>
        <button
          type="button"
          className={`${styles.calcKey} ${pressedKey === '.' ? styles.calcKeyPressed : ''}`.trim()}
          onClick={inputDecimal}
        >
          .
        </button>
        <button
          type="button"
          className={`${styles.calcKey} ${styles.calcKeyEquals} ${pressedKey === 'Enter' ? styles.calcKeyPressed : ''}`.trim()}
          onClick={evaluateEquals}
          aria-label="Bằng (Enter)"
        >
          =
        </button>
      </div>

      {history.length > 0 && (
        <div className={styles.calcHistoryBox}>
          <div className={styles.sectionLabelRow} style={{ justifyContent: 'flex-end' }}>
            <button
              type="button"
              className={styles.quickChipBtn}
              onClick={() => setHistory([])}
              aria-label="Xóa lịch sử phép tính"
              title="Xóa lịch sử"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '3px 6px',
              }}
            >
              <Trash2 size={13} aria-hidden="true" />
            </button>
          </div>
          <div className={styles.calcHistoryList}>
            {history.map((item) => (
              <button
                key={item.id}
                type="button"
                className={styles.calcHistoryItem}
                onClick={() => {
                  setDisplayInput(String(item.result));
                  setWaitingNextOperand(true);
                  setErrorMessage(null);
                }}
              >
                <span>{item.expression}</span>
                <strong>= {formatCalculatorNumber(item.result)}</strong>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
