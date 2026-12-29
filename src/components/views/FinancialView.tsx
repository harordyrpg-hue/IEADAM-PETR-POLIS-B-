import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  DollarSign,
  TrendingUp,
  TrendingDown,
  Calendar,
  FileText,
  Image as ImageIcon,
  Plus,
  ArrowUpRight,
  ArrowDownLeft,
  Search,
  CheckCircle2,
  Clock,
  AlertCircle,
  Paperclip,
  Trash2,
  Edit2,
  Download,
  Eye,
  X,
  CreditCard,
  ShieldAlert,
  SlidersHorizontal,
  ChevronRight,
  HelpCircle,
  CalendarDays,
  PieChart,
  Tag,
  Check,
  Building,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.js';
import {
  FinancialTransaction,
  FinancialBill,
  FinancialTransactionType,
  FinancialBillType,
  FinancialCategory,
  FinancialPaymentMethod,
  FinancialBillPriority,
  FinancialReceipt,
  FinancialSummary,
} from '../../types.js';
import { api } from '../../services/api.js';
import {
  exportFinancialStatementPDF,
  exportFinancialStatementImage,
  FINANCIAL_CATEGORY_LABELS,
  PAYMENT_METHOD_LABELS,
  formatCurrency,
  formatDateBR,
} from '../../utils/financialExport.js';
import { HubHeader, HubMenuRow } from '../ui/HubMenuRow.js';
import { getDefaultTabForUser } from '../../utils/accessControl.js';

export const FinancialView: React.FC = () => {
  const {
    user,
    canAccessFinances,
    financialTransactions,
    financialBills,
    ensureFinancesLoaded,
    createFinancialTransaction,
    updateFinancialTransaction,
    deleteFinancialTransaction,
    createFinancialBill,
    updateFinancialBill,
    deleteFinancialBill,
    settleFinancialBill,
    notify,
    requestConfirm,
    setActiveTab,
  } = useApp();

  useEffect(() => {
    if (canAccessFinances) {
      ensureFinancesLoaded();
    }
  }, [canAccessFinances, ensureFinancesLoaded]);

  // Active inner sub-tab
  const [activeSubTab, setActiveSubTab] = useState<
    'menu' | 'ledger' | 'bills' | 'forecast' | 'categories' | 'reports'
  >('menu');

  // Filter & Search
  const [periodFilter, setPeriodFilter] = useState<'this_month' | 'last_month' | 'last_3_months' | 'this_year' | 'all'>('this_month');
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'entrada' | 'saida'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [billTypeFilter, setBillTypeFilter] = useState<FinancialBillType>('a_pagar');

  // Transaction Modal State
  const [isTxModalOpen, setIsTxModalOpen] = useState(false);
  const [editingTxId, setEditingTxId] = useState<string | null>(null);
  const [txType, setTxType] = useState<FinancialTransactionType>('entrada');
  const [txTitle, setTxTitle] = useState('');
  const [txAmount, setTxAmount] = useState('');
  const [txDate, setTxDate] = useState(new Date().toISOString().split('T')[0]);
  const [txCategory, setTxCategory] = useState<FinancialCategory>('dizimos_ofertas');
  const [txDescription, setTxDescription] = useState('');
  const [txCounterparty, setTxCounterparty] = useState('');
  const [txPaymentMethod, setTxPaymentMethod] = useState<FinancialPaymentMethod>('pix');
  const [txReceipt, setTxReceipt] = useState<FinancialReceipt | null>(null);
  const [isUploadingReceipt, setIsUploadingReceipt] = useState(false);
  const [isSavingTx, setIsSavingTx] = useState(false);

  // Bill / Future Expense Modal State
  const [isBillModalOpen, setIsBillModalOpen] = useState(false);
  const [editingBillId, setEditingBillId] = useState<string | null>(null);
  const [billType, setBillType] = useState<FinancialBillType>('a_pagar');
  const [billTitle, setBillTitle] = useState('');
  const [billAmount, setBillAmount] = useState('');
  const [billCategory, setBillCategory] = useState<FinancialCategory>('equipamentos');
  const [billDescription, setBillDescription] = useState('');
  const [billCounterparty, setBillCounterparty] = useState('');
  const [billDueDate, setBillDueDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [billHasNoForecast, setBillHasNoForecast] = useState<boolean>(false);
  const [billPriority, setBillPriority] = useState<FinancialBillPriority>('media');
  const [billReceipt, setBillReceipt] = useState<FinancialReceipt | null>(null);
  const [isSavingBill, setIsSavingBill] = useState(false);

  // Settle Bill Dialog
  const [settlingBill, setSettlingBill] = useState<FinancialBill | null>(null);
  const [settleMethod, setSettleMethod] = useState<FinancialPaymentMethod>('pix');
  const [settleCreateTx, setSettleCreateTx] = useState(true);
  const [isSettling, setIsSettling] = useState(false);

  // Receipt Viewer Modal
  const [viewingReceipt, setViewingReceipt] = useState<{ url: string; name: string; type: string } | null>(null);

  // File input ref for receipt uploads
  const txFileInputRef = useRef<HTMLInputElement | null>(null);
  const billFileInputRef = useRef<HTMLInputElement | null>(null);

  // 1. Period Date Bounds Calculation
  const periodBounds = useMemo(() => {
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth(); // 0-indexed

    if (periodFilter === 'this_month') {
      const start = new Date(currentYear, currentMonth, 1).toISOString().split('T')[0];
      const end = new Date(currentYear, currentMonth + 1, 0).toISOString().split('T')[0];
      const monthName = now.toLocaleString('pt-BR', { month: 'long', year: 'numeric' });
      return { start, end, label: monthName.charAt(0).toUpperCase() + monthName.slice(1) };
    }

    if (periodFilter === 'last_month') {
      const start = new Date(currentYear, currentMonth - 1, 1).toISOString().split('T')[0];
      const end = new Date(currentYear, currentMonth, 0).toISOString().split('T')[0];
      const lastMonthDate = new Date(currentYear, currentMonth - 1, 1);
      const monthName = lastMonthDate.toLocaleString('pt-BR', { month: 'long', year: 'numeric' });
      return { start, end, label: monthName.charAt(0).toUpperCase() + monthName.slice(1) };
    }

    if (periodFilter === 'last_3_months') {
      const start = new Date(currentYear, currentMonth - 2, 1).toISOString().split('T')[0];
      const end = new Date(currentYear, currentMonth + 1, 0).toISOString().split('T')[0];
      return { start, end, label: 'Últimos 3 Meses' };
    }

    if (periodFilter === 'this_year') {
      const start = `${currentYear}-01-01`;
      const end = `${currentYear}-12-31`;
      return { start, end, label: `Ano ${currentYear}` };
    }

    return { start: '1970-01-01', end: '2099-12-31', label: 'Todo o Histórico' };
  }, [periodFilter]);

  // 2. Filtered Transactions
  const filteredTransactions = useMemo(() => {
    return financialTransactions.filter((tx) => {
      // Period check
      if (tx.date < periodBounds.start || tx.date > periodBounds.end) {
        return false;
      }

      // Type check
      if (typeFilter !== 'all' && tx.type !== typeFilter) {
        return false;
      }

      // Category check
      if (categoryFilter !== 'all' && tx.category !== categoryFilter) {
        return false;
      }

      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchTitle = tx.title.toLowerCase().includes(q);
        const matchDesc = tx.description?.toLowerCase().includes(q);
        const matchCounter = tx.counterparty?.toLowerCase().includes(q);
        const matchMethod = tx.paymentMethod.toLowerCase().includes(q);
        if (!matchTitle && !matchDesc && !matchCounter && !matchMethod) {
          return false;
        }
      }

      return true;
    });
  }, [financialTransactions, periodBounds, typeFilter, categoryFilter, searchQuery]);

  // 3. Consolidated Overall Balance & Summary
  const summary: FinancialSummary = useMemo(() => {
    // Current balance is calculated from ALL confirmed transactions ever recorded in caixa
    const totalAllIncome = financialTransactions
      .filter((t) => t.type === 'entrada' && t.status === 'confirmado')
      .reduce((sum, t) => sum + (t.amount || 0), 0);

    const totalAllExpense = financialTransactions
      .filter((t) => t.type === 'saida' && t.status === 'confirmado')
      .reduce((sum, t) => sum + (t.amount || 0), 0);

    const currentBalance = totalAllIncome - totalAllExpense;

    // Period income and expense
    const periodIncome = filteredTransactions
      .filter((t) => t.type === 'entrada' && t.status === 'confirmado')
      .reduce((sum, t) => sum + (t.amount || 0), 0);

    const periodExpense = filteredTransactions
      .filter((t) => t.type === 'saida' && t.status === 'confirmado')
      .reduce((sum, t) => sum + (t.amount || 0), 0);

    // Pending payable & receivable
    const pendingPayable = financialBills
      .filter((b) => b.type === 'a_pagar' && b.status === 'pendente')
      .reduce((sum, b) => sum + (b.amount || 0), 0);

    const pendingReceivable = financialBills
      .filter((b) => b.type === 'a_receber' && b.status === 'pendente')
      .reduce((sum, b) => sum + (b.amount || 0), 0);

    // Future expenses with defined date
    const futureWithDate = financialBills
      .filter((b) => b.type === 'a_pagar' && b.status === 'pendente' && !b.hasNoForecast && b.dueDate)
      .reduce((sum, b) => sum + (b.amount || 0), 0);

    // Future expenses without forecast (sem previsão)
    const futureWithoutForecast = financialBills
      .filter((b) => b.type === 'a_pagar' && b.status === 'pendente' && b.hasNoForecast)
      .reduce((sum, b) => sum + (b.amount || 0), 0);

    return {
      currentBalance,
      totalIncome: periodIncome,
      totalExpense: periodExpense,
      pendingPayable,
      pendingReceivable,
      futureExpensesWithDate: futureWithDate,
      futureExpensesWithoutForecast: futureWithoutForecast,
    };
  }, [financialTransactions, filteredTransactions, financialBills]);

  // 4. Expenses by Category for Charts/Progress Bars
  const categoryExpenses = useMemo(() => {
    const map: Record<string, number> = {};
    const saidas = filteredTransactions.filter((t) => t.type === 'saida');
    let total = 0;

    saidas.forEach((tx) => {
      const cat = tx.category || 'outro';
      map[cat] = (map[cat] || 0) + (tx.amount || 0);
      total += tx.amount || 0;
    });

    const entries = Object.entries(map).map(([catKey, amount]) => ({
      category: catKey,
      label: FINANCIAL_CATEGORY_LABELS[catKey] || catKey,
      amount,
      percentage: total > 0 ? (amount / total) * 100 : 0,
    }));

    entries.sort((a, b) => b.amount - a.amount);
    return { entries, total };
  }, [filteredTransactions]);

  // 5. Future Expenses separated by with-date vs without-forecast
  const futureExpensesWithDate = useMemo(() => {
    return financialBills
      .filter((b) => b.type === 'a_pagar' && !b.hasNoForecast && b.dueDate)
      .sort((a, b) => new Date(a.dueDate!).getTime() - new Date(b.dueDate!).getTime());
  }, [financialBills]);

  const futureExpensesWithoutForecast = useMemo(() => {
    return financialBills
      .filter((b) => b.type === 'a_pagar' && b.hasNoForecast)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [financialBills]);

  // Handle Receipt Upload for Transaction
  const handleTxReceiptSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setIsUploadingReceipt(true);
      notify('Enviando arquivo do comprovante...', 'info');
      const receipt = await api.uploadFinancialReceipt(file);
      setTxReceipt(receipt);
      notify('Comprovante anexado com sucesso!', 'success');
    } catch {
      notify('Erro ao anexar comprovante.', 'error');
    } finally {
      setIsUploadingReceipt(false);
      if (txFileInputRef.current) txFileInputRef.current.value = '';
    }
  };

  // Handle Receipt Upload for Bill
  const handleBillReceiptSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setIsUploadingReceipt(true);
      notify('Enviando comprovante/boleto...', 'info');
      const receipt = await api.uploadFinancialReceipt(file);
      setBillReceipt(receipt);
      notify('Comprovante anexado com sucesso!', 'success');
    } catch {
      notify('Erro ao anexar comprovante.', 'error');
    } finally {
      setIsUploadingReceipt(false);
      if (billFileInputRef.current) billFileInputRef.current.value = '';
    }
  };

  // Save Transaction
  const handleSaveTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountNum = parseFloat(txAmount.replace(',', '.'));
    if (!txTitle.trim() || isNaN(amountNum) || amountNum <= 0) {
      notify('Por favor, informe um título e um valor válido maior que zero.', 'error');
      return;
    }

    try {
      setIsSavingTx(true);
      if (editingTxId) {
        await updateFinancialTransaction(editingTxId, {
          type: txType,
          title: txTitle.trim(),
          amount: amountNum,
          date: txDate,
          category: txCategory,
          description: txDescription.trim(),
          counterparty: txCounterparty.trim() || (txType === 'entrada' ? 'Origem Não Especificada' : 'Favorecido Não Especificado'),
          paymentMethod: txPaymentMethod,
          receipt: txReceipt,
        });
      } else {
        await createFinancialTransaction({
          type: txType,
          title: txTitle.trim(),
          amount: amountNum,
          date: txDate,
          category: txCategory,
          description: txDescription.trim(),
          counterparty: txCounterparty.trim() || (txType === 'entrada' ? 'Origem Não Especificada' : 'Favorecido Não Especificado'),
          paymentMethod: txPaymentMethod,
          receipt: txReceipt,
          status: 'confirmado',
        });
      }

      setIsTxModalOpen(false);
      resetTxForm();
    } catch {
      notify('Erro ao salvar lançamento.', 'error');
    } finally {
      setIsSavingTx(false);
    }
  };

  // Open Edit Transaction Modal
  const handleOpenEditTx = (tx: FinancialTransaction) => {
    setEditingTxId(tx.id);
    setTxType(tx.type);
    setTxTitle(tx.title);
    setTxAmount(tx.amount.toString());
    setTxDate(tx.date);
    setTxCategory((tx.category as FinancialCategory) || 'outro');
    setTxDescription(tx.description || '');
    setTxCounterparty(tx.counterparty || '');
    setTxPaymentMethod(tx.paymentMethod);
    setTxReceipt(tx.receipt || null);
    setIsTxModalOpen(true);
  };

  const resetTxForm = () => {
    setEditingTxId(null);
    setTxType('entrada');
    setTxTitle('');
    setTxAmount('');
    setTxDate(new Date().toISOString().split('T')[0]);
    setTxCategory('dizimos_ofertas');
    setTxDescription('');
    setTxCounterparty('');
    setTxPaymentMethod('pix');
    setTxReceipt(null);
  };

  // Save Bill / Future Expense
  const handleSaveBill = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountNum = parseFloat(billAmount.replace(',', '.'));
    if (!billTitle.trim() || isNaN(amountNum) || amountNum <= 0) {
      notify('Por favor, informe uma descrição e valor válido.', 'error');
      return;
    }

    try {
      setIsSavingBill(true);
      if (editingBillId) {
        await updateFinancialBill(editingBillId, {
          type: billType,
          title: billTitle.trim(),
          amount: amountNum,
          category: billCategory,
          description: billDescription.trim(),
          counterparty: billCounterparty.trim() || 'Fornecedor / Responsável',
          dueDate: billHasNoForecast ? null : billDueDate,
          hasNoForecast: billHasNoForecast,
          priority: billPriority,
          receipt: billReceipt,
        });
      } else {
        await createFinancialBill({
          type: billType,
          title: billTitle.trim(),
          amount: amountNum,
          category: billCategory,
          description: billDescription.trim(),
          counterparty: billCounterparty.trim() || 'Fornecedor / Responsável',
          dueDate: billHasNoForecast ? null : billDueDate,
          hasNoForecast: billHasNoForecast,
          priority: billPriority,
          receipt: billReceipt,
          status: 'pendente',
        });
      }

      setIsBillModalOpen(false);
      resetBillForm();
    } catch {
      notify('Erro ao salvar conta.', 'error');
    } finally {
      setIsSavingBill(false);
    }
  };

  // Open Edit Bill Modal
  const handleOpenEditBill = (b: FinancialBill) => {
    setEditingBillId(b.id);
    setBillType(b.type);
    setBillTitle(b.title);
    setBillAmount(b.amount.toString());
    setBillCategory((b.category as FinancialCategory) || 'outro');
    setBillDescription(b.description || '');
    setBillCounterparty(b.counterparty || '');
    setBillDueDate(b.dueDate || new Date().toISOString().split('T')[0]);
    setBillHasNoForecast(!!b.hasNoForecast);
    setBillPriority(b.priority);
    setBillReceipt(b.receipt || null);
    setIsBillModalOpen(true);
  };

  const resetBillForm = () => {
    setEditingBillId(null);
    setBillType('a_pagar');
    setBillTitle('');
    setBillAmount('');
    setBillCategory('equipamentos');
    setBillDescription('');
    setBillCounterparty('');
    setBillDueDate(new Date().toISOString().split('T')[0]);
    setBillHasNoForecast(false);
    setBillPriority('media');
    setBillReceipt(null);
  };

  // Settle Bill (Dar baixa e registrar no caixa)
  const handleConfirmSettle = async () => {
    if (!settlingBill) return;

    try {
      setIsSettling(true);
      await settleFinancialBill(settlingBill, settleMethod, settleCreateTx);
      setSettlingBill(null);
    } catch {
      notify('Erro ao liquidar conta.', 'error');
    } finally {
      setIsSettling(false);
    }
  };

  // Export PDF Handler
  const handleExportPDF = () => {
    notify('Gerando Extrato Oficial em PDF...', 'info');
    exportFinancialStatementPDF({
      periodLabel: periodBounds.label,
      transactions: filteredTransactions,
      bills: financialBills,
      summary,
      generatedByName: user?.name || 'Administrador PT-B Mídia',
    });
  };

  // Export Image Handler
  const handleExportImage = async () => {
    notify('Gerando Imagem Oficial do Extrato (PNG)...', 'info');
    try {
      await exportFinancialStatementImage({
        periodLabel: periodBounds.label,
        transactions: filteredTransactions,
        bills: financialBills,
        summary,
        generatedByName: user?.name || 'Administrador PT-B Mídia',
      });
      notify('Imagem do extrato baixada com sucesso!', 'success');
    } catch {
      notify('Erro ao gerar imagem do extrato.', 'error');
    }
  };

  // Access Control Guard
  if (!canAccessFinances) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center p-6 text-center">
        <div className="w-16 h-16 rounded-2xl bg-ptb-gold-soft border border-ptb-gold-border flex items-center justify-center mb-4 text-ptb-gold-text">
          <ShieldAlert className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-bold text-ptb-text mb-2">Acesso Restrito ao Livro Financeiro</h2>
        <p className="text-xs text-ptb-text-secondary max-w-md leading-relaxed mb-6">
          O controle de caixa, movimentações financeiras e extratos da equipe de mídia são protegidos e reservados exclusivamente para Super Administradores e Administradores com autorização.
        </p>
        <div className="px-4 py-2 bg-ptb-card border border-ptb-border rounded-xl text-ptb-text-secondary text-xs flex items-center gap-2">
          <span>Seu cargo atual:</span>
          <span className="font-semibold text-ptb-text-soft">{user?.roleLabel || 'Membro da Mídia'}</span>
        </div>
      </div>
    );
  }

  const subTabTitleMap: Record<typeof activeSubTab, string> = {
    menu: 'Tesouraria',
    ledger: 'Lançamentos',
    bills: 'Contas',
    forecast: 'Previsão',
    categories: 'Categorias',
    reports: 'Relatórios',
  };

  return (
    <div className="max-w-3xl mx-auto space-y-5 pb-12 animate-in fade-in duration-200">
      {/* Header with Back Button */}
      <HubHeader
        title={subTabTitleMap[activeSubTab]}
        backLabel={activeSubTab === 'menu' ? 'Voltar para o início' : 'Voltar para Tesouraria'}
        onBack={() => {
          if (activeSubTab === 'menu') {
            setActiveTab(getDefaultTabForUser(user));
          } else {
            setActiveSubTab('menu');
          }
        }}
        rightSlot={
          activeSubTab !== 'menu' ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  resetTxForm();
                  setTxType('entrada');
                  setIsTxModalOpen(true);
                }}
                className="px-2.5 min-h-[36px] bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl cursor-pointer whitespace-nowrap"
              >
                + Entrada
              </button>
              <button
                type="button"
                onClick={() => {
                  resetTxForm();
                  setTxType('saida');
                  setIsTxModalOpen(true);
                }}
                className="px-2.5 min-h-[36px] bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold rounded-xl cursor-pointer whitespace-nowrap"
              >
                - Saída
              </button>
            </div>
          ) : undefined
        }
      />

      {/* MENU HUB: TESOURARIA */}
      {activeSubTab === 'menu' && (
        <div className="space-y-4">
          {/* Dark Highlight Card: Saldo em caixa */}
          <div className="ptb-highlight-card p-5 sm:p-6 space-y-3">
            <div className="text-xs sm:text-sm font-medium ptb-highlight-muted">
              Saldo em caixa
            </div>
            <div className="text-3xl sm:text-4xl font-extrabold font-mono tabular-nums text-white tracking-tight">
              {formatCurrency(summary.currentBalance)}
            </div>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs sm:text-sm font-mono tabular-nums">
              <span className="text-white/90">
                <span className="ptb-highlight-muted font-sans mr-1.5">Entradas</span>
                {formatCurrency(summary.totalIncome)}
              </span>
              <span className="text-white/90">
                <span className="ptb-highlight-muted font-sans mr-1.5">Saídas</span>
                {formatCurrency(summary.totalExpense)}
              </span>
            </div>
          </div>

          {/* 2-Column + Entrada / - Saída Row */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => {
                resetTxForm();
                setTxType('entrada');
                setIsTxModalOpen(true);
              }}
              className="min-h-[52px] ptb-card hover:bg-ptb-surface hover:border-emerald-500/40 text-emerald-700 dark:text-emerald-400 font-bold text-sm transition-colors cursor-pointer active:scale-[0.98]"
            >
              + Entrada
            </button>

            <button
              type="button"
              onClick={() => {
                resetTxForm();
                setTxType('saida');
                setIsTxModalOpen(true);
              }}
              className="min-h-[52px] ptb-card hover:bg-ptb-surface hover:border-rose-500/40 text-rose-700 dark:text-rose-400 font-bold text-sm transition-colors cursor-pointer active:scale-[0.98]"
            >
              - Saída
            </button>
          </div>

          {/* Menu Rows: All Treasury Options */}
          <div className="space-y-2.5">
            <HubMenuRow
              icon={DollarSign}
              title="Lançamentos"
              description="Entradas e saídas"
              badge={filteredTransactions.length > 0 ? filteredTransactions.length : undefined}
              onClick={() => setActiveSubTab('ledger')}
            />

            <HubMenuRow
              icon={FileText}
              title="Contas"
              description="A pagar e a receber"
              badge={
                financialBills.filter((b) => b.status === 'pendente').length > 0
                  ? financialBills.filter((b) => b.status === 'pendente').length
                  : undefined
              }
              onClick={() => setActiveSubTab('bills')}
            />

            <HubMenuRow
              icon={TrendingUp}
              title="Previsão"
              description="Próximos meses"
              badge={
                futureExpensesWithDate.length + futureExpensesWithoutForecast.length > 0
                  ? futureExpensesWithDate.length + futureExpensesWithoutForecast.length
                  : undefined
              }
              onClick={() => setActiveSubTab('forecast')}
            />

            <HubMenuRow
              icon={PieChart}
              title="Categorias"
              description="Para onde vai o dinheiro"
              onClick={() => setActiveSubTab('categories')}
            />

            <HubMenuRow
              icon={Download}
              title="Relatórios"
              description="PDF ou imagem"
              onClick={() => setActiveSubTab('reports')}
            />
          </div>
        </div>
      )}

      {/* Compact Period Selector shown inside sub-screens */}
      {activeSubTab !== 'menu' && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs text-ptb-text-secondary font-mono tabular-nums">
            Saldo: <span className="font-bold text-ptb-text">{formatCurrency(summary.currentBalance)}</span>
          </div>
          <select
            value={periodFilter}
            onChange={(e) => setPeriodFilter(e.target.value as any)}
            className="px-3 min-h-[38px] bg-ptb-card border border-ptb-border rounded-xl text-ptb-text-soft text-xs font-semibold focus:outline-none focus:border-ptb-gold cursor-pointer"
          >
            <option value="this_month">Este Mês</option>
            <option value="last_month">Mês Anterior</option>
            <option value="last_3_months">Últimos 3 Meses</option>
            <option value="this_year">Ano Atual</option>
            <option value="all">Todo o Histórico</option>
          </select>
        </div>
      )}

      {/* SUB-TAB 1: LIVRO CAIXA */}
      {activeSubTab === 'ledger' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 p-3 bg-ptb-card border border-ptb-border rounded-xl">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-ptb-text-secondary absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Buscar lançamento..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 min-h-[40px] bg-ptb-bg border border-ptb-border rounded-xl text-xs text-ptb-text placeholder:text-ptb-text-muted focus:outline-none focus:border-ptb-gold"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setTypeFilter('all')}
                className={`flex-1 sm:flex-none px-3 min-h-[38px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  typeFilter === 'all' ? 'bg-ptb-surface text-ptb-text' : 'text-ptb-text-secondary hover:text-ptb-text-soft'
                }`}
              >
                Todas
              </button>
              <button
                onClick={() => setTypeFilter('entrada')}
                className={`flex-1 sm:flex-none px-3 min-h-[38px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  typeFilter === 'entrada'
                    ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-400'
                    : 'text-ptb-text-secondary hover:text-emerald-700 dark:hover:text-emerald-400'
                }`}
              >
                Entradas
              </button>
              <button
                onClick={() => setTypeFilter('saida')}
                className={`flex-1 sm:flex-none px-3 min-h-[38px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  typeFilter === 'saida'
                    ? 'bg-rose-500/20 text-rose-700 dark:text-rose-400'
                    : 'text-ptb-text-secondary hover:text-rose-700 dark:hover:text-rose-400'
                }`}
              >
                Saídas
              </button>
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full sm:w-auto px-3 min-h-[40px] bg-ptb-bg border border-ptb-border rounded-xl text-xs text-ptb-text-mid focus:outline-none focus:border-ptb-gold cursor-pointer"
            >
              <option value="all">Todas Categorias</option>
              {Object.entries(FINANCIAL_CATEGORY_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          {filteredTransactions.length === 0 ? (
            <div className="p-10 text-center bg-ptb-card border border-ptb-border rounded-2xl">
              <FileText className="w-9 h-9 text-ptb-text-muted mx-auto mb-2" />
              <h3 className="text-sm font-semibold text-ptb-text-mid">Nenhum lançamento no período</h3>
              <p className="text-xs text-ptb-text-muted mt-1 mb-4">
                Registre uma entrada ou saída para acompanhar o caixa.
              </p>
              <div className="flex justify-center gap-2">
                <button
                  onClick={() => {
                    resetTxForm();
                    setTxType('entrada');
                    setIsTxModalOpen(true);
                  }}
                  className="px-4 min-h-[38px] bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold cursor-pointer"
                >
                  Nova Entrada
                </button>
                <button
                  onClick={() => {
                    resetTxForm();
                    setTxType('saida');
                    setIsTxModalOpen(true);
                  }}
                  className="px-4 min-h-[38px] bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold cursor-pointer"
                >
                  Nova Saída
                </button>
              </div>
            </div>
          ) : (
            <div className="bg-ptb-card border border-ptb-border rounded-2xl overflow-hidden divide-y divide-ptb-border">
              {filteredTransactions.map((tx) => {
                const isIncome = tx.type === 'entrada';
                return (
                  <div
                    key={tx.id}
                    className="p-4 hover:bg-ptb-surface/30 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                          isIncome
                            ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                            : 'bg-rose-500/10 text-rose-700 dark:text-rose-400'
                        }`}
                      >
                        {isIncome ? <ArrowUpRight className="w-4 h-4" /> : <ArrowDownLeft className="w-4 h-4" />}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-sm text-ptb-text truncate">{tx.title}</div>
                        <div className="text-xs text-ptb-text-secondary mt-0.5 truncate">
                          {tx.counterparty}
                          {tx.description && ` · ${tx.description}`}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-ptb-text-muted mt-1">
                          <span className="font-mono tabular-nums">{formatDateBR(tx.date)}</span>
                          <span>·</span>
                          <span>{FINANCIAL_CATEGORY_LABELS[tx.category] || tx.category}</span>
                          <span>·</span>
                          <span>{PAYMENT_METHOD_LABELS[tx.paymentMethod] || tx.paymentMethod}</span>
                          {tx.receipt && (
                            <>
                              <span>·</span>
                              <button
                                onClick={() => setViewingReceipt(tx.receipt!)}
                                className="text-sky-700 dark:text-sky-400 hover:underline font-medium inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Paperclip className="w-3 h-3" />
                                Comprovante
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-ptb-border/70">
                      <div className="sm:text-right">
                        <div
                          className={`text-sm sm:text-base font-bold font-mono tabular-nums ${
                            isIncome ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'
                          }`}
                        >
                          {isIncome ? '+ ' : '- '}
                          {formatCurrency(tx.amount)}
                        </div>
                        <div className="text-[11px] text-ptb-text-muted">por {tx.createdByName}</div>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => handleOpenEditTx(tx)}
                          className="p-2 hover:bg-ptb-surface text-ptb-text-secondary hover:text-ptb-gold-text rounded-lg transition-colors cursor-pointer"
                          title="Editar"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={async () => {
                            const confirmed = await requestConfirm({
                              title: 'Excluir lançamento',
                              message: `Excluir o lançamento "${tx.title}" de ${formatCurrency(tx.amount)}?`,
                              confirmLabel: 'Excluir',
                              danger: true,
                            });
                            if (confirmed) {
                              await deleteFinancialTransaction(tx.id);
                            }
                          }}
                          className="p-2 hover:bg-ptb-surface text-ptb-text-secondary hover:text-red-800 dark:hover:text-red-400 rounded-lg transition-colors cursor-pointer"
                          title="Excluir"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 2: CONTAS A PAGAR & RECEBER */}
      {activeSubTab === 'bills' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-3 bg-ptb-card border border-ptb-border rounded-xl">
            <div className="flex items-center gap-1 p-1 bg-ptb-bg rounded-xl border border-ptb-border">
              <button
                onClick={() => setBillTypeFilter('a_pagar')}
                className={`flex-1 sm:flex-none px-3.5 min-h-[36px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  billTypeFilter === 'a_pagar' ? 'bg-rose-500 text-white' : 'text-ptb-text-secondary hover:text-ptb-text'
                }`}
              >
                A Pagar ({financialBills.filter((b) => b.type === 'a_pagar' && b.status === 'pendente').length})
              </button>
              <button
                onClick={() => setBillTypeFilter('a_receber')}
                className={`flex-1 sm:flex-none px-3.5 min-h-[36px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  billTypeFilter === 'a_receber' ? 'bg-emerald-500 text-white' : 'text-ptb-text-secondary hover:text-ptb-text'
                }`}
              >
                A Receber ({financialBills.filter((b) => b.type === 'a_receber' && b.status === 'pendente').length})
              </button>
            </div>

            <button
              onClick={() => {
                resetBillForm();
                setBillType(billTypeFilter);
                setIsBillModalOpen(true);
              }}
              className="flex items-center justify-center gap-1.5 px-4 min-h-[40px] bg-ptb-gold hover:bg-ptb-gold-hover text-ptb-on-gold text-xs font-bold rounded-xl transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>{billTypeFilter === 'a_pagar' ? 'Nova Conta a Pagar' : 'Nova Conta a Receber'}</span>
            </button>
          </div>

          {financialBills.filter((b) => b.type === billTypeFilter).length === 0 ? (
            <div className="p-10 text-center bg-ptb-card border border-ptb-border rounded-2xl">
              <Clock className="w-9 h-9 text-ptb-text-muted mx-auto mb-2" />
              <h3 className="text-sm font-semibold text-ptb-text-mid">
                Nenhuma conta {billTypeFilter === 'a_pagar' ? 'a pagar' : 'a receber'}
              </h3>
              <button
                onClick={() => {
                  resetBillForm();
                  setBillType(billTypeFilter);
                  setIsBillModalOpen(true);
                }}
                className="mt-4 px-4 min-h-[38px] bg-ptb-gold text-ptb-on-gold font-bold rounded-xl text-xs cursor-pointer"
              >
                Cadastrar Conta
              </button>
            </div>
          ) : (
            <div className="bg-ptb-card border border-ptb-border rounded-2xl overflow-hidden divide-y divide-ptb-border">
              {financialBills
                .filter((b) => b.type === billTypeFilter)
                .map((b) => {
                  const isPaid = b.status === 'pago';
                  const isPending = b.status === 'pendente';
                  const isOverdue = isPending && b.dueDate && new Date(b.dueDate) < new Date(new Date().toISOString().split('T')[0]);

                  return (
                    <div
                      key={b.id}
                      className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${isPaid ? 'opacity-65' : ''}`}
                    >
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                            isPaid
                              ? 'bg-ptb-surface text-emerald-700 dark:text-emerald-400'
                              : isOverdue
                              ? 'bg-red-500/15 text-red-700 dark:text-red-400'
                              : 'bg-ptb-gold-soft text-ptb-gold-text'
                          }`}
                        >
                          {isPaid ? <CheckCircle2 className="w-4 h-4" /> : <Clock className="w-4 h-4" />}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-sm text-ptb-text truncate">{b.title}</span>
                            <span className={`text-[11px] font-semibold ${isPaid ? 'text-emerald-700 dark:text-emerald-400' : isOverdue ? 'text-red-700 dark:text-red-400' : 'text-ptb-gold-text'}`}>
                              {isPaid ? '· Pago' : isOverdue ? '· Vencido' : '· A vencer'}
                            </span>
                            {b.priority === 'urgente' && (
                              <span className="text-[11px] font-semibold text-red-700 dark:text-red-400">· Urgente</span>
                            )}
                          </div>

                          <div className="text-xs text-ptb-text-secondary mt-0.5 truncate">
                            {b.counterparty}
                            {b.description && ` · ${b.description}`}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-ptb-text-muted mt-1">
                            <span className="font-mono tabular-nums">
                              {b.hasNoForecast ? 'Sem previsão' : `Vence em ${formatDateBR(b.dueDate)}`}
                            </span>
                            <span>·</span>
                            <span>{FINANCIAL_CATEGORY_LABELS[b.category] || b.category}</span>
                            {b.receipt && (
                              <>
                                <span>·</span>
                                <button
                                  onClick={() => setViewingReceipt(b.receipt!)}
                                  className="text-sky-700 dark:text-sky-400 hover:underline font-medium inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Paperclip className="w-3 h-3" />
                                  Anexo
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-ptb-border/70">
                        <div className="sm:text-right">
                          <div className="text-base font-bold font-mono tabular-nums text-ptb-text">
                            {formatCurrency(b.amount)}
                          </div>
                        </div>

                        {isPending && (
                          <button
                            onClick={() => {
                              setSettlingBill(b);
                              setSettleMethod('pix');
                              setSettleCreateTx(true);
                            }}
                            className="px-3 min-h-[36px] bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>{b.type === 'a_pagar' ? 'Pagar' : 'Receber'}</span>
                          </button>
                        )}

                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => handleOpenEditBill(b)}
                            className="p-2 hover:bg-ptb-surface text-ptb-text-secondary hover:text-ptb-gold-text rounded-lg transition-colors cursor-pointer"
                            title="Editar"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={async () => {
                              const confirmed = await requestConfirm({
                                title: 'Excluir conta',
                                message: `Excluir conta "${b.title}"?`,
                                confirmLabel: 'Excluir',
                                danger: true,
                              });
                              if (confirmed) {
                                await deleteFinancialBill(b.id);
                              }
                            }}
                            className="p-2 hover:bg-ptb-surface text-ptb-text-secondary hover:text-red-800 dark:hover:text-red-400 rounded-lg transition-colors cursor-pointer"
                            title="Excluir"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 3: GASTOS FUTUROS & PREVISÕES */}
      {activeSubTab === 'forecast' && (
        <div className="space-y-6">
          <div className="p-4 bg-ptb-card border border-ptb-border rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-ptb-text">
                Planejamento de Gastos Futuros
              </h3>
              <p className="text-xs text-ptb-text-secondary mt-0.5">
                Despesas previstas com data ou demandas sem data definida.
              </p>
            </div>
            <button
              onClick={() => {
                resetBillForm();
                setBillType('a_pagar');
                setIsBillModalOpen(true);
              }}
              className="px-4 min-h-[40px] bg-ptb-gold hover:bg-ptb-gold-hover text-ptb-on-gold font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Novo Gasto Planejado</span>
            </button>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between border-b border-ptb-border pb-2">
              <h4 className="text-sm font-semibold text-ptb-text-soft">Com data marcada</h4>
              <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">
                {formatCurrency(summary.futureExpensesWithDate)}
              </span>
            </div>

            {futureExpensesWithDate.length === 0 ? (
              <div className="p-6 text-center bg-ptb-card border border-ptb-border rounded-xl text-ptb-text-muted text-xs">
                Nenhum gasto futuro com data marcada.
              </div>
            ) : (
              <div className="bg-ptb-card border border-ptb-border rounded-2xl overflow-hidden divide-y divide-ptb-border">
                {futureExpensesWithDate.map((b) => (
                  <div key={b.id} className="p-4 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-ptb-text truncate">{b.title}</div>
                      <div className="text-xs text-ptb-text-secondary mt-0.5 truncate">
                        {formatDateBR(b.dueDate)} · {b.counterparty} · {FINANCIAL_CATEGORY_LABELS[b.category] || b.category}
                      </div>
                    </div>
                    <div className="text-sm sm:text-base font-bold text-ptb-gold-text font-mono tabular-nums shrink-0">
                      {formatCurrency(b.amount)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between border-b border-ptb-border pb-2">
              <h4 className="text-sm font-semibold text-ptb-text-soft">Sem previsão de data</h4>
              <span className="text-xs font-semibold text-purple-700 dark:text-purple-400 font-mono tabular-nums">
                {formatCurrency(summary.futureExpensesWithoutForecast)}
              </span>
            </div>

            {futureExpensesWithoutForecast.length === 0 ? (
              <div className="p-6 text-center bg-ptb-card border border-ptb-border rounded-xl text-ptb-text-muted text-xs">
                Nenhum gasto sem previsão mapeado.
              </div>
            ) : (
              <div className="bg-ptb-card border border-ptb-border rounded-2xl overflow-hidden divide-y divide-ptb-border">
                {futureExpensesWithoutForecast.map((b) => (
                  <div key={b.id} className="p-4 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-ptb-text truncate">{b.title}</div>
                      <div className="text-xs text-ptb-text-secondary mt-0.5 truncate">
                        {b.counterparty} · {FINANCIAL_CATEGORY_LABELS[b.category] || b.category}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-sm sm:text-base font-bold text-purple-700 dark:text-purple-300 font-mono tabular-nums">
                        {formatCurrency(b.amount)}
                      </div>
                      <button
                        onClick={() => handleOpenEditBill(b)}
                        className="text-xs text-ptb-gold-text hover:underline mt-0.5 cursor-pointer"
                      >
                        Definir data
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 4: CATEGORIAS */}
      {activeSubTab === 'categories' && (
        <div className="p-4 sm:p-5 bg-ptb-card border border-ptb-border rounded-2xl space-y-5">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-ptb-text">
              Gastos por Categoria ({periodBounds.label})
            </h3>
            <p className="text-xs text-ptb-text-secondary mt-0.5">
              Resumo proporcional das despesas no período.
            </p>
          </div>

          {categoryExpenses.entries.length === 0 ? (
            <div className="p-8 text-center text-ptb-text-muted text-xs">
              Nenhuma despesa registrada no período.
            </div>
          ) : (
            <div className="space-y-3.5">
              {categoryExpenses.entries.map((item) => (
                <div key={item.category} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-ptb-text-soft truncate pr-2">{item.label}</span>
                    <div className="flex items-center gap-3 shrink-0 font-mono tabular-nums">
                      <span className="text-ptb-text-secondary">{item.percentage.toFixed(1)}%</span>
                      <span className="font-bold text-ptb-text">{formatCurrency(item.amount)}</span>
                    </div>
                  </div>
                  <div className="w-full h-2 bg-ptb-bg rounded-full overflow-hidden border border-ptb-border">
                    <div
                      className="h-full bg-ptb-gold rounded-full transition-all duration-300"
                      style={{ width: `${Math.min(100, Math.max(3, item.percentage))}%` }}
                    />
                  </div>
                </div>
              ))}

              <div className="pt-3 border-t border-ptb-border flex items-center justify-between text-sm font-bold text-ptb-text">
                <span>Total</span>
                <span className="text-rose-700 dark:text-rose-400 font-mono tabular-nums">{formatCurrency(categoryExpenses.total)}</span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 5: RELATÓRIOS */}
      {activeSubTab === 'reports' && (
        <div className="space-y-4">
          <div className="ptb-highlight-card p-5 space-y-3">
            <div className="text-xs font-medium ptb-highlight-muted">
              Extrato do período ({periodBounds.label})
            </div>
            <div className="text-2xl sm:text-3xl font-extrabold font-mono tabular-nums text-white tracking-tight">
              {formatCurrency(summary.currentBalance)}
            </div>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs font-mono tabular-nums text-white/90">
              <span>
                <span className="ptb-highlight-muted font-sans mr-1.5">Entradas</span>
                {formatCurrency(summary.totalIncome)}
              </span>
              <span>
                <span className="ptb-highlight-muted font-sans mr-1.5">Saídas</span>
                {formatCurrency(summary.totalExpense)}
              </span>
              <span>
                <span className="ptb-highlight-muted font-sans mr-1.5">Lançamentos</span>
                {filteredTransactions.length}
              </span>
            </div>
          </div>

          <div className="space-y-2.5">
            <HubMenuRow
              icon={Download}
              title="Exportar em PDF"
              description={`Extrato oficial completo (${periodBounds.label})`}
              onClick={handleExportPDF}
            />
            <HubMenuRow
              icon={ImageIcon}
              title="Exportar em Imagem (PNG)"
              description={`Resumo visual para compartilhamento (${periodBounds.label})`}
              onClick={() => void handleExportImage()}
            />
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 1: NOVA ENTRADA / SAÍDA / EDIÇÃO DE TRANSAÇÃO     */}
      {/* ======================================================== */}
      {isTxModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm overflow-y-auto">
          <div className="bg-ptb-card border border-ptb-border-strong rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl my-8">
            <div className="flex items-center justify-between p-4 border-b border-ptb-border">
              <h3 className="font-bold text-ptb-text text-base flex items-center gap-2">
                <DollarSign className="w-5 h-5 text-ptb-gold-text" />
                {editingTxId
                  ? 'Editar Lançamento Financeiro'
                  : txType === 'entrada'
                  ? 'Registrar Entrada de Dinheiro'
                  : 'Registrar Saída de Dinheiro'}
              </h3>
              <button
                onClick={() => setIsTxModalOpen(false)}
                className="text-ptb-text-secondary hover:text-ptb-text-soft p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveTransaction} className="p-5 space-y-4">
              {/* Type Switcher */}
              <div className="grid grid-cols-2 gap-2 p-1 bg-ptb-bg rounded-xl border border-ptb-border">
                <button
                  type="button"
                  onClick={() => setTxType('entrada')}
                  className={`py-2 rounded-lg text-xs font-bold transition-colors flex items-center justify-center gap-1.5 ${
                    txType === 'entrada'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-ptb-text-secondary hover:text-ptb-text-soft'
                  }`}
                >
                  <ArrowUpRight className="w-4 h-4" />
                  Entrada (Receita)
                </button>
                <button
                  type="button"
                  onClick={() => setTxType('saida')}
                  className={`py-2 rounded-lg text-xs font-bold transition-colors flex items-center justify-center gap-1.5 ${
                    txType === 'saida'
                      ? 'bg-rose-600 text-white shadow-sm'
                      : 'text-ptb-text-secondary hover:text-ptb-text-soft'
                  }`}
                >
                  <ArrowDownLeft className="w-4 h-4" />
                  Saída (Despesa)
                </button>
              </div>

              {/* Título & Valor */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-ptb-text-mid uppercase tracking-wider mb-1">
                    Título / Identificação do Lançamento *
                  </label>
                  <input
                    type="text"
                    required
                    value={txTitle}
                    onChange={(e) => setTxTitle(e.target.value)}
                    placeholder={txType === 'entrada' ? 'Ex: Oferta Especial de Missões, Dízimos Mídia' : 'Ex: Compra de Cabos HDMI 4K, Link Internet'}
                    className="w-full px-3 py-2 bg-ptb-bg border border-ptb-border-strong rounded-xl text-ptb-text placeholder:text-ptb-text-muted focus:outline-none focus:border-ptb-gold text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-ptb-text-mid uppercase tracking-wider mb-1">
                    Valor (R$) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={txAmount}
                    onChange={(e) => setTxAmount(e.target.value)}
                    placeholder="0,00"
                    className="w-full px-3 py-2 bg-ptb-bg border border-ptb-border-strong rounded-xl text-ptb-text placeholder:text-ptb-text-muted focus:outline-none focus:border-ptb-gold font-mono tabular-nums text-sm font-bold"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-ptb-text-mid uppercase tracking-wider mb-1">
                    Data do Lançamento
                  </label>
                  <input
                    type="date"
                    required
                    value={txDate}
                    onChange={(e) => setTxDate(e.target.value)}
                    className="w-full px-3 py-2 bg-ptb-bg border border-ptb-border-strong rounded-xl text-ptb-text focus:outline-none focus:border-ptb-gold text-xs font-mono tabular-nums"
                  />
                </div>
              </div>

              {/* Origem / Favorecido (De onde veio ou para onde vai o dinheiro) */}
              <div>
                <label className="block text-[11px] font-semibold text-ptb-text-mid uppercase tracking-wider mb-1">
                  {txType === 'entrada'
                    ? 'De onde veio o dinheiro? (Origem / Pagador) *'
                    : 'Para onde vai o dinheiro? (Favorecido / Loja / Destino) *'}
                </label>
                <input
                  type="text"
                  required
                  value={txCounterparty}
                  onChange={(e) => setTxCounterparty(e.target.value)}
                  placeholder={
                    txType === 'entrada'
                      ? 'Ex: Membro / Doação Externa / Venda de Camisas'
                      : 'Ex: Loja Eletrônica X, Operadora de Internet, Técnico Y'
                  }
                  className="w-full px-3 py-2 bg-ptb-bg border border-ptb-border-strong rounded-xl text-ptb-text placeholder:text-ptb-text-muted focus:outline-none focus:border-ptb-gold text-xs"
                />
              </div>

              {/* Motivo Detalhado / Justificativa */}
              <div>
                <label className="block text-[11px] font-semibold text-ptb-text-mid uppercase tracking-wider mb-1">
                  Motivo / Justificativa Detalhada da Operação
                </label>
                <textarea
                  rows={2}
                  value={txDescription}
                  onChange={(e) => setTxDescription(e.target.value)}
                  placeholder={
                    txType === 'entrada'
                      ? 'Ex: Oferta voluntária destinada à troca da lente da câmera principal.'
                      : 'Ex: Reposição de 3 cabos HDMI de 10 metros para o telão de LED do altar.'
                  }
                  className="w-full px-3 py-2 bg-ptb-bg border border-ptb-border-strong rounded-xl text-ptb-text placeholder:text-ptb-text-muted focus:outline-none focus:border-ptb-gold text-xs"
                />
              </div>

              {/* Categoria & Forma de Pagamento */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-ptb-text-mid uppercase tracking-wider mb-1">
                    Categoria Financeira
                  </label>
                  <select
                    value={txCategory}
                    onChange={(e) => setTxCategory(e.target.value as FinancialCategory)}
                    className="w-full px-3 py-2 bg-ptb-bg border border-ptb-border-strong rounded-xl text-ptb-text focus:outline-none focus:border-ptb-gold text-xs"
                  >
                    {Object.entries(FINANCIAL_CATEGORY_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-ptb-text-mid uppercase tracking-wider mb-1">
                    Forma de Pagamento
                  </label>
                  <select
                    value={txPaymentMethod}
                    onChange={(e) => setTxPaymentMethod(e.target.value as FinancialPaymentMethod)}
                    className="w-full px-3 py-2 bg-ptb-bg border border-ptb-border-strong rounded-xl text-ptb-text focus:outline-none focus:border-ptb-gold text-xs"
                  >
                    {Object.entries(PAYMENT_METHOD_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Comprovante Anexo (PDF ou Imagem) */}
              <div>
                <label className="block text-[11px] font-semibold text-ptb-text-mid uppercase tracking-wider mb-1">
                  Comprovante / Recibo (PDF ou Imagem)
                </label>
                <input
                  ref={txFileInputRef}
                  type="file"
                  accept="image/*,application/pdf"
                  onChange={handleTxReceiptSelect}
                  className="hidden"
                />

                {txReceipt ? (
                  <div className="flex items-center justify-between p-2.5 bg-ptb-bg border border-emerald-500/30 rounded-xl">
                    <div className="flex items-center gap-2 text-xs text-ptb-text-soft truncate">
                      {txReceipt.type === 'pdf' ? (
                        <FileText className="w-4 h-4 text-red-700 dark:text-red-400 shrink-0" />
                      ) : (
                        <ImageIcon className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                      )}
                      <span className="truncate">{txReceipt.name}</span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setViewingReceipt(txReceipt)}
                        className="p-1 hover:text-ptb-gold-text text-ptb-text-secondary"
                        title="Visualizar"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setTxReceipt(null)}
                        className="p-1 hover:text-red-800 dark:hover:text-red-400 text-ptb-text-secondary"
                        title="Remover"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={isUploadingReceipt}
                    onClick={() => txFileInputRef.current?.click()}
                    className="w-full py-2.5 px-3 border border-dashed border-ptb-border-strong hover:border-ptb-gold bg-ptb-bg/60 rounded-xl text-xs text-ptb-text-secondary hover:text-ptb-text-soft transition-colors flex items-center justify-center gap-2"
                  >
                    <Paperclip className="w-4 h-4 text-ptb-text-secondary" />
                    <span>{isUploadingReceipt ? 'Enviando comprovante...' : 'Clique para anexar comprovante (PDF ou Foto)'}</span>
                  </button>
                )}
              </div>

              {/* Buttons */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-ptb-border">
                <button
                  type="button"
                  onClick={() => setIsTxModalOpen(false)}
                  className="px-4 py-2 bg-ptb-surface hover:bg-ptb-surface-hover text-ptb-text-mid rounded-xl text-xs font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSavingTx}
                  className={`px-5 py-2 font-bold rounded-xl text-xs shadow-md transition-colors disabled:opacity-50 ${
                    txType === 'entrada'
                      ? 'bg-emerald-500 hover:bg-emerald-400 text-ptb-on-gold'
                      : 'bg-rose-500 hover:bg-rose-400 text-white'
                  }`}
                >
                  {isSavingTx ? 'Salvando...' : editingTxId ? 'Atualizar Lançamento' : 'Confirmar Lançamento'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 2: NOVA CONTA A PAGAR / RECEBER / GASTO FUTURO   */}
      {/* ======================================================== */}
      {isBillModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm overflow-y-auto">
          <div className="bg-ptb-card border border-ptb-border-strong rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl my-8">
            <div className="flex items-center justify-between p-4 border-b border-ptb-border">
              <h3 className="font-bold text-ptb-text text-base flex items-center gap-2">
                <Clock className="w-5 h-5 text-ptb-gold-text" />
                {editingBillId
                  ? 'Editar Conta / Previsão'
                  : billType === 'a_pagar'
                  ? 'Cadastrar Conta a Pagar / Gasto Futuro'
                  : 'Cadastrar Conta a Receber'}
              </h3>
              <button
                onClick={() => setIsBillModalOpen(false)}
                className="text-ptb-text-secondary hover:text-ptb-text-soft p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveBill} className="p-5 space-y-4">
              {/* Type Switcher */}
              <div className="grid grid-cols-2 gap-2 p-1 bg-ptb-bg rounded-xl border border-ptb-border">
                <button
                  type="button"
                  onClick={() => setBillType('a_pagar')}
                  className={`py-2 rounded-lg text-xs font-bold transition-colors ${
                    billType === 'a_pagar'
                      ? 'bg-rose-600 text-white shadow-sm'
                      : 'text-ptb-text-secondary hover:text-ptb-text-soft'
                  }`}
                >
                  Conta a Pagar / Gasto
                </button>
                <button
                  type="button"
                  onClick={() => setBillType('a_receber')}
                  className={`py-2 rounded-lg text-xs font-bold transition-colors ${
                    billType === 'a_receber'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-ptb-text-secondary hover:text-ptb-text-soft'
                  }`}
                >
                  Conta a Receber
                </button>
              </div>

              {/* Título & Valor */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-ptb-text-mid uppercase tracking-wider mb-1">
                    Descrição da Conta / Gasto *
                  </label>
                  <input
                    type="text"
                    required
                    value={billTitle}
                    onChange={(e) => setBillTitle(e.target.value)}
                    placeholder="Ex: Mensalidade Streaming, Microfone sem Fio, Manutenção"
                    className="w-full px-3 py-2 bg-ptb-bg border border-ptb-border-strong rounded-xl text-ptb-text placeholder:text-ptb-text-muted focus:outline-none focus:border-ptb-gold text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-ptb-text-mid uppercase tracking-wider mb-1">
                    Valor Estimado (R$) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={billAmount}
                    onChange={(e) => setBillAmount(e.target.value)}
                    placeholder="0,00"
                    className="w-full px-3 py-2 bg-ptb-bg border border-ptb-border-strong rounded-xl text-ptb-text placeholder:text-ptb-text-muted focus:outline-none focus:border-ptb-gold font-mono tabular-nums text-sm font-bold"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-ptb-text-mid uppercase tracking-wider mb-1">
                    Prioridade
                  </label>
                  <select
                    value={billPriority}
                    onChange={(e) => setBillPriority(e.target.value as FinancialBillPriority)}
                    className="w-full px-3 py-2 bg-ptb-bg border border-ptb-border-strong rounded-xl text-ptb-text focus:outline-none focus:border-ptb-gold text-xs"
                  >
                    <option value="baixa">Baixa</option>
                    <option value="media">Média</option>
                    <option value="alta">Alta</option>
                    <option value="urgente">Urgente</option>
                  </select>
                </div>
              </div>

              {/* Favorecido / Pagador */}
              <div>
                <label className="block text-[11px] font-semibold text-ptb-text-mid uppercase tracking-wider mb-1">
                  {billType === 'a_pagar' ? 'Favorecido (Quem receberá) *' : 'Pagador (Quem pagará) *'}
                </label>
                <input
                  type="text"
                  required
                  value={billCounterparty}
                  onChange={(e) => setBillCounterparty(e.target.value)}
                  placeholder="Ex: Fornecedor de Cabos, Loja Musical, Membro"
                  className="w-full px-3 py-2 bg-ptb-bg border border-ptb-border-strong rounded-xl text-ptb-text placeholder:text-ptb-text-muted focus:outline-none focus:border-ptb-gold text-xs"
                />
              </div>

              {/* Data ou "Gasto Sem Previsão" Checkbox */}
              <div className="p-3 bg-ptb-bg rounded-xl border border-ptb-border space-y-2">
                <label className="flex items-center gap-2 text-xs text-ptb-text-soft cursor-pointer">
                  <input
                    type="checkbox"
                    checked={billHasNoForecast}
                    onChange={(e) => setBillHasNoForecast(e.target.checked)}
                    className="w-4 h-4 rounded text-ptb-gold-text focus:ring-0 bg-ptb-card border-ptb-border-strong"
                  />
                  <span className="font-semibold text-ptb-gold-text">Gasto sem previsão de data</span>
                  <span className="text-ptb-text-secondary text-[11px]">(Demanda mapeada para o futuro)</span>
                </label>

                {!billHasNoForecast && (
                  <div>
                    <label className="block text-[11px] font-semibold text-ptb-text-mid uppercase tracking-wider mb-1">
                      Data Prevista para Pagamento *
                    </label>
                    <input
                      type="date"
                      required={!billHasNoForecast}
                      value={billDueDate}
                      onChange={(e) => setBillDueDate(e.target.value)}
                      className="w-full px-3 py-2 bg-ptb-card border border-ptb-border-strong rounded-xl text-ptb-text focus:outline-none focus:border-ptb-gold text-xs font-mono tabular-nums"
                    />
                  </div>
                )}
              </div>

              {/* Comprovante / Boleto Anexo */}
              <div>
                <label className="block text-[11px] font-semibold text-ptb-text-mid uppercase tracking-wider mb-1">
                  Boleto / Orçamento / Comprovante (PDF ou Foto)
                </label>
                <input
                  ref={billFileInputRef}
                  type="file"
                  accept="image/*,application/pdf"
                  onChange={handleBillReceiptSelect}
                  className="hidden"
                />

                {billReceipt ? (
                  <div className="flex items-center justify-between p-2.5 bg-ptb-bg border border-ptb-gold-border rounded-xl">
                    <div className="flex items-center gap-2 text-xs text-ptb-text-soft truncate">
                      {billReceipt.type === 'pdf' ? (
                        <FileText className="w-4 h-4 text-red-700 dark:text-red-400 shrink-0" />
                      ) : (
                        <ImageIcon className="w-4 h-4 text-ptb-gold-text shrink-0" />
                      )}
                      <span className="truncate">{billReceipt.name}</span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setViewingReceipt(billReceipt)}
                        className="p-1 hover:text-ptb-gold-text text-ptb-text-secondary"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setBillReceipt(null)}
                        className="p-1 hover:text-red-800 dark:hover:text-red-400 text-ptb-text-secondary"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={isUploadingReceipt}
                    onClick={() => billFileInputRef.current?.click()}
                    className="w-full py-2.5 px-3 border border-dashed border-ptb-border-strong hover:border-ptb-gold bg-ptb-bg/60 rounded-xl text-xs text-ptb-text-secondary hover:text-ptb-text-soft transition-colors flex items-center justify-center gap-2"
                  >
                    <Paperclip className="w-4 h-4 text-ptb-text-secondary" />
                    <span>{isUploadingReceipt ? 'Enviando...' : 'Anexar Boleto / Orçamento (PDF ou Foto)'}</span>
                  </button>
                )}
              </div>

              {/* Buttons */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-ptb-border">
                <button
                  type="button"
                  onClick={() => setIsBillModalOpen(false)}
                  className="px-4 py-2 bg-ptb-surface hover:bg-ptb-surface-hover text-ptb-text-mid rounded-xl text-xs font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSavingBill}
                  className="px-5 py-2 bg-ptb-gold hover:bg-ptb-gold-hover text-ptb-on-gold font-bold rounded-xl text-xs shadow-md transition-colors disabled:opacity-50"
                >
                  {isSavingBill ? 'Salvando...' : editingBillId ? 'Atualizar Conta' : 'Salvar Conta'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 3: LIQUIDAR / DAR BAIXA EM CONTA                   */}
      {/* ======================================================== */}
      {settlingBill && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-ptb-card border border-ptb-border-strong rounded-2xl w-full max-w-md overflow-hidden shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-ptb-border">
              <h3 className="font-bold text-ptb-text text-base flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
                Confirmar Liquidação / Pagamento
              </h3>
              <button onClick={() => setSettlingBill(null)} className="text-ptb-text-secondary hover:text-ptb-text-soft">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 bg-ptb-bg rounded-xl border border-ptb-border space-y-1">
              <div className="text-xs text-ptb-text-secondary">Conta a liquidar:</div>
              <div className="font-bold text-sm text-ptb-text">{settlingBill.title}</div>
              <div className="text-lg font-bold text-ptb-gold-text font-mono tabular-nums">
                {formatCurrency(settlingBill.amount)}
              </div>
              <div className="text-[11px] text-ptb-text-secondary">
                Favorecido: {settlingBill.counterparty}
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-ptb-text-mid uppercase tracking-wider mb-1">
                Forma de Pagamento Utilizada
              </label>
              <select
                value={settleMethod}
                onChange={(e) => setSettleMethod(e.target.value as FinancialPaymentMethod)}
                className="w-full px-3 py-2 bg-ptb-bg border border-ptb-border-strong rounded-xl text-ptb-text text-xs focus:outline-none focus:border-ptb-gold"
              >
                {Object.entries(PAYMENT_METHOD_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <label className="flex items-center gap-2 p-3 bg-ptb-bg rounded-xl border border-ptb-border text-xs text-ptb-text-soft cursor-pointer">
              <input
                type="checkbox"
                checked={settleCreateTx}
                onChange={(e) => setSettleCreateTx(e.target.checked)}
                className="w-4 h-4 rounded text-emerald-500 focus:ring-0 bg-ptb-card border-ptb-border-strong"
              />
              <span>
                Lançar automaticamente como{' '}
                <strong className={settlingBill.type === 'a_pagar' ? 'text-rose-700 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'}>
                  {settlingBill.type === 'a_pagar' ? 'Saída de Caixa' : 'Entrada de Caixa'}
                </strong>{' '}
                no Livro Caixa
              </span>
            </label>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-ptb-border">
              <button
                type="button"
                onClick={() => setSettlingBill(null)}
                className="px-4 py-2 bg-ptb-surface hover:bg-ptb-surface-hover text-ptb-text-mid rounded-xl text-xs font-semibold"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isSettling}
                onClick={handleConfirmSettle}
                className="px-5 py-2 bg-emerald-500 hover:bg-emerald-400 text-ptb-on-gold font-bold rounded-xl text-xs shadow-md disabled:opacity-50"
              >
                {isSettling ? 'Confirmando...' : 'Confirmar Baixa'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 4: VISUALIZADOR DE COMPROVANTE (IMAGEM OU PDF)     */}
      {/* ======================================================== */}
      {viewingReceipt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
          <div className="bg-ptb-card border border-ptb-border-strong rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between p-4 border-b border-ptb-border">
              <div className="flex items-center gap-2">
                {viewingReceipt.type === 'pdf' ? (
                  <FileText className="w-5 h-5 text-red-700 dark:text-red-400" />
                ) : (
                  <ImageIcon className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
                )}
                <span className="font-bold text-sm text-ptb-text truncate max-w-sm sm:max-w-md">
                  {viewingReceipt.name}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={viewingReceipt.url}
                  download={viewingReceipt.name}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1 bg-ptb-surface hover:bg-ptb-surface-hover text-ptb-text-soft text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Baixar</span>
                </a>
                <button
                  onClick={() => setViewingReceipt(null)}
                  className="text-ptb-text-secondary hover:text-ptb-text-soft p-1"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-4 flex-1 overflow-auto flex items-center justify-center bg-ptb-bg">
              {viewingReceipt.type === 'image' && viewingReceipt.url ? (
                <img
                  src={viewingReceipt.url}
                  alt={viewingReceipt.name}
                  className="max-h-[70vh] max-w-full object-contain rounded-lg shadow-lg"
                />
              ) : viewingReceipt.type === 'pdf' ? (
                <div className="w-full h-[65vh] flex flex-col items-center justify-center space-y-4 text-center">
                  <FileText className="w-16 h-16 text-red-700 dark:text-red-400" />
                  <div className="text-ptb-text-soft font-semibold text-sm">
                    Documento PDF de Comprovante
                  </div>
                  <p className="text-xs text-ptb-text-secondary max-w-md">
                    Clique abaixo para visualizar o PDF completo em uma nova aba ou salvar diretamente em seu dispositivo.
                  </p>
                  <a
                    href={viewingReceipt.url}
                    target="_blank"
                    rel="noreferrer"
                    className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white rounded-xl text-xs font-bold flex items-center gap-2"
                  >
                    <Download className="w-4 h-4" />
                    Abrir / Baixar Documento PDF
                  </a>
                </div>
              ) : (
                <div className="p-8 text-center text-ptb-text-secondary text-xs">
                  Arquivo anexado. Clique em &ldquo;Baixar&rdquo; acima para abrir.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
