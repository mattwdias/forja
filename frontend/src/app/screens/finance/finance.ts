import { Component, ViewEncapsulation, computed, inject, signal } from '@angular/core';
import { Month } from '../../core/dates';
import { money, plural, shortDay, sum } from '../../core/format';
import type { FinanceEntryDto, RecurringDto, SavingsGoalDto } from '../../model/api.types';
import { financeColor, INCOME_COLOR } from '../../model/labels';
import { FinanceService } from '../../service/finance.service';
import { ScanService } from '../../service/scan.service';
import { StateService } from '../../service/state.service';
import { ToastService } from '../../service/toast.service';
// import { FilePick } from '../../ui/file-pick/file-pick';
import { Icon } from '../../ui/icon/icon';
import { ModalService } from '../../ui/modal/modal.service';
import { describeFiles, WaitDialog } from '../../ui/modal/wait-dialog';
import { MonthNav } from '../../ui/month-nav/month-nav';
import { PageHead } from '../../ui/page-head/page-head';
import { Donut, type Slice } from '../../ui/rings/donut';
import { MiniRing } from '../../ui/rings/mini-ring';
import { EntryForm } from './entry-form/entry-form';
import { SavingsForm } from './savings-form/savings-form';
import { SavingsMove } from './savings-move/savings-move';
import { StatementDialog } from './statement-dialog/statement-dialog';

const DONUT_SLICES = 6, OTHERS_COLOR = '#57534e', TOP_CATEGORIES = 7;
const total = (entries: FinanceEntryDto[]) => sum(entries.map(entry => entry.amount));

/** Receitas e despesas do mês, caixinhas e contas que se repetem. */
@Component({
  selector: 'sigo-finance',
  imports: [Donut, /* FilePick, */ Icon, MiniRing, MonthNav, PageHead],
  templateUrl: './finance.html',
  styleUrl: './finance.scss',
  encapsulation: ViewEncapsulation.None,
})
export class Finance {
  protected readonly finance = inject(FinanceService);
  private readonly scanner = inject(ScanService);
  private readonly modal = inject(ModalService);
  private readonly toast = inject(ToastService);
  protected readonly life = inject(StateService).life;
  protected readonly money = money;
  protected readonly plural = plural;
  protected readonly shortDay = shortDay;
  protected readonly abs = Math.abs;
  protected readonly min = Math.min;
  protected readonly round = Math.round;
  protected readonly colorOf = financeColor;
  protected readonly incomeColor = INCOME_COLOR;
  protected readonly every: Record<RecurringDto['every'], string> = { week: 'toda semana', month: 'todo mês', year: 'todo ano' };

  protected readonly month = signal(Month.current());
  protected readonly entries = computed(() => this.life().finance.entries.filter(entry => entry.day.startsWith(this.month().key)).sort((a, b) => b.day.localeCompare(a.day)));
  protected readonly incomes = computed(() => this.entries().filter(entry => entry.type === 'income'));
  protected readonly expenses = computed(() => this.entries().filter(entry => entry.type === 'expense'));
  protected readonly received = computed(() => total(this.incomes()));
  protected readonly spent = computed(() => total(this.expenses()));
  protected readonly balance = computed(() => this.received() - this.spent());
  protected readonly largest = computed(() => Math.max(this.received(), this.spent(), 1));
  protected readonly summary = computed(() => {
    const received = this.received(), spent = this.spent();
    if (received) return spent <= received ? `Você gastou ${Math.round(spent / received * 100)}% do que entrou.` : `Saiu ${money(spent - received)} a mais do que entrou.`;
    return spent ? 'Nenhuma receita lançada neste mês.' : 'Nenhum lançamento neste mês. Use "Nova entrada" ou mande o extrato.';
  });

  /** Despesas por categoria, da maior para a menor. */
  private readonly categories = computed(() => {
    const totals = new Map<string, number>();
    for (const { category, amount } of this.expenses()) totals.set(category, (totals.get(category) ?? 0) + amount);
    return [...totals].map(([category, total]) => ({ category, total })).sort((a, b) => b.total - a.total);
  });
  protected readonly topCategories = computed(() => this.categories().slice(0, TOP_CATEGORIES));
  protected readonly slices = computed<Slice[]>(() => {
    const others = sum(this.categories().slice(DONUT_SLICES).map(item => item.total));
    const slices = this.categories().slice(0, DONUT_SLICES).map(({ category, total }) => ({ value: total, color: financeColor(category), label: `${category}: ${money(total)}` }));
    return others ? [...slices, { value: others, color: OTHERS_COLOR, label: `Outras: ${money(others)}` }] : slices;
  });
  /** quanto da caixinha já foi guardado, de 0 a 1 ou mais */
  protected saved(goal: SavingsGoalDto): number { return goal.target ? goal.saved / goal.target : 0; }

  protected add(): void { this.modal.open(EntryForm, { inputs: { added: day => this.month.set(new Month(day.slice(0, 7))) } }); }
  protected addSavings(): void { this.modal.open(SavingsForm); }
  protected moveSavings(goal: SavingsGoalDto, direction: 'deposit' | 'withdraw'): void { this.modal.open(SavingsMove, { inputs: { goal, direction } }); }
  protected async removeSavings(goal: SavingsGoalDto): Promise<void> {
    if (await this.modal.confirm({ title: 'Apagar caixinha?', text: `"${goal.name}" será removida.`, ok: 'Apagar' })) await this.finance.removeSavingsGoal(goal);
  }
  protected async stop(item: RecurringDto): Promise<void> {
    const text = `"${item.description}" para de entrar sozinha. Lançamentos antigos continuam.`;
    if (await this.modal.confirm({ title: 'Parar recorrência?', text, ok: 'Parar' })) await this.finance.stopRecurring(item);
  }

  /** A IA lê o print ou PDF do extrato e lança cada linha. */
  protected async readStatement(files: File[]): Promise<void> {
    if (!(await this.scanner.canReadStatement(files))) return;
    const close = this.modal.open(WaitDialog, { inputs: { heading: 'Lançando o extrato', sub: describeFiles(files, 'arquivos'), text: 'Lendo cada linha e lançando. Pode levar um minuto.' } });
    try {
      const { reply, conversation_id } = await this.scanner.readStatement(files);
      if (close()) this.modal.open(StatementDialog, { inputs: { reply: reply.content, conversationId: conversation_id } });
      else this.toast.show('Extrato lido. A conversa está no Assistente.');
    } catch (error) { close(); this.toast.error(error); }
  }
}
