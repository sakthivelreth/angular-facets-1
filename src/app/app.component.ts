import {
  Component,
  signal,
  computed,
  ElementRef,
  ViewChild,
  OnInit,
  OnDestroy,
} from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

interface DriveRow {
  slot: string;
  security_status: string;
}

interface ColumnConfig {
  label: string;
  map: keyof DriveRow;
  type: 'text' | 'select';
  options?: { key: number; value: string }[];
}

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.css'],
})
export class AppComponent implements OnInit, OnDestroy {
  @ViewChild('searchInputEl') searchInputEl!: ElementRef<HTMLInputElement>;
  @ViewChild('searchBoxEl') searchBoxEl!: ElementRef<HTMLDivElement>;

  valueDropdownOffset = signal(0);

  // ------- Column Config -------
  columns: ColumnConfig[] = [
    { label: 'Slot Number', map: 'slot', type: 'text' },
    {
      label: 'Security Status',
      map: 'security_status',
      type: 'select',
      options: [
        { key: 1, value: 'Ready' },
        { key: 2, value: 'Progress' },
        { key: 3, value: 'Pending' },
      ],
    },
  ];

  // ------- Example Data -------
  data: DriveRow[] = [
    { slot: '1', security_status: 'Ready' },
    { slot: '2', security_status: 'Pending' },
    { slot: '3', security_status: 'Progress' },
  ];

  activeFilters = signal<Partial<Record<keyof DriveRow, string>>>({});
  selectedColumn = signal<ColumnConfig | null>(null);
  showColumnDropdown = signal(false);
  showValueDropdown = signal(false);
  searchInput = signal('');

  // Computed: selected column type
  selectedColumnType = computed(() => this.selectedColumn()?.type || null);

  // Filtered table
  filteredData = computed(() =>
    this.data.filter((row) =>
      Object.entries(this.activeFilters()).every(
        ([col, val]) => row[col as keyof DriveRow] === val
      )
    )
  );

  // Filtered columns for dropdown
  filteredColumns = computed(() => {
    const typed = this.searchInput();
    return this.availableColumns().filter((col) =>
      col.label.toLowerCase().includes(typed.toLowerCase())
    );
  });

  availableColumns = computed(() =>
    this.columns.filter((col) => !(col.map in this.activeFilters()))
  );

  // Possible values for select column
  possibleValues = computed((): string[] => {
    const col = this.selectedColumn();
    if (!col || col.type === 'text') return [];

    const colConfig = this.columns.find((c) => c.map === col.map);
    if (!colConfig || !colConfig.options) return [];

    const typed = this.searchInput().split(':')[1]?.trim() || '';
    const allValues: string[] = colConfig.options.map((o) => o.value);

    return typed
      ? allValues.filter((v) => v.toLowerCase().includes(typed.toLowerCase()))
      : allValues;
  });

  private clickListener = (event: MouseEvent) => {
    if (!this.searchBoxEl?.nativeElement.contains(event.target as Node)) {
      this.showColumnDropdown.set(false);
      this.showValueDropdown.set(false);
    }
  };

  constructor(private sanitizer: DomSanitizer) {}

  ngOnInit() {
    document.addEventListener('click', this.clickListener);
  }

  ngOnDestroy() {
    document.removeEventListener('click', this.clickListener);
  }

  // ----- EVENTS -----
  onFocusSearch() {
    const col = this.selectedColumn();
    const inputEl = this.searchInputEl.nativeElement;

    if (!col) {
      this.showColumnDropdown.set(true);
      this.showValueDropdown.set(false);
      return;
    }

    if (col.type === 'text') {
      const prefix = `${col.label}: `;
      if (!this.searchInput().startsWith(prefix)) {
        // Prefill only if not already prefixed
        this.searchInput.set(prefix);
        // Place cursor at the end
        setTimeout(() =>
          inputEl.setSelectionRange(prefix.length, prefix.length)
        );
      }
      this.showValueDropdown.set(false);
    }

    if (col.type === 'select') {
      // Prefill for select columns
      const prefix = `${col.label}: `;
      if (!this.searchInput().startsWith(prefix)) {
        this.searchInput.set(prefix);
      }
      this.showValueDropdown.set(true);

      setTimeout(() => {
        inputEl.setSelectionRange(
          this.searchInput().length,
          this.searchInput().length
        );

        // Compute dropdown offset for select
        const span = document.createElement('span');
        span.style.visibility = 'hidden';
        span.style.position = 'absolute';
        span.style.whiteSpace = 'pre';
        span.style.font = getComputedStyle(inputEl).font;
        span.innerText = prefix;
        document.body.appendChild(span);
        this.valueDropdownOffset.set(span.offsetWidth);
        document.body.removeChild(span);
      });
    }
  }

  onSearchInput(value: string) {
    this.searchInput.set(value);

    if (!this.selectedColumn()) {
      this.showColumnDropdown.set(true);
    } else if (this.selectedColumnType() === 'select') {
      this.showValueDropdown.set(true);
    }
  }

  selectColumn(col: ColumnConfig) {
    this.selectedColumn.set(col);
    this.showColumnDropdown.set(false);

    if (col.type === 'select') {
      // Prefill input for select columns
      this.searchInput.set(`${col.label}: `);
      this.showValueDropdown.set(true);
    } else {
      // For text columns, leave input empty
      this.searchInput.set('');
      this.showValueDropdown.set(false);
    }

    setTimeout(() => {
      const inputEl = this.searchInputEl.nativeElement;
      inputEl.focus();

      if (col.type === 'select') {
        // Move cursor to end for select
        inputEl.setSelectionRange(inputEl.value.length, inputEl.value.length);

        // Compute dropdown offset for select
        const span = document.createElement('span');
        span.style.visibility = 'hidden';
        span.style.position = 'absolute';
        span.style.whiteSpace = 'pre';
        span.style.font = getComputedStyle(inputEl).font;
        span.innerText = `${col.label}: `;
        document.body.appendChild(span);
        this.valueDropdownOffset.set(span.offsetWidth);
        document.body.removeChild(span);
      }
    });
  }

  selectValue(val: string) {
    const col = this.selectedColumn();
    if (!col) return;

    this.activeFilters.update((f) => ({ ...f, [col.map]: val }));
    this.selectedColumn.set(null);
    this.searchInput.set('');
    this.showValueDropdown.set(false);

    setTimeout(() => this.searchInputEl.nativeElement.focus());
  }

  onEnter() {
    const col = this.selectedColumn();
    if (!col) return;

    // Only handle text type here
    if (col.type === 'text') {
      let inputValue = this.searchInput().trim();

      // Remove column label prefix if present
      const prefix = `${col.label}:`;
      if (inputValue.startsWith(prefix)) {
        inputValue = inputValue.slice(prefix.length).trim();
      }

      if (!inputValue) return; // nothing to add

      // Add filter
      this.activeFilters.update((f) => ({ ...f, [col.map]: inputValue }));

      // Clear input and reset selected column
      this.searchInput.set('');
      this.selectedColumn.set(null);
    }
  }

  removeChip(col: keyof DriveRow) {
    this.activeFilters.update((f) => {
      const { [col]: _, ...rest } = f;
      return rest;
    });
  }

  highlightMatch(item: string): SafeHtml {
    const typed = this.selectedColumn()
      ? this.searchInput().split(':')[1]?.trim() || ''
      : this.searchInput();

    if (!typed) return item;

    const escaped = typed.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
    const regex = new RegExp(`(${escaped})`, 'gi');

    const result = item.replace(regex, `<span class="highlight">$1</span>`);
    return this.sanitizer.bypassSecurityTrustHtml(result);
  }

  getColumnLabel(map: keyof DriveRow): string {
    const col = this.columns.find((c) => c.map === map);
    return col ? col.label : map;
  }

  getCellValue(row: DriveRow, col: ColumnConfig): string {
    return row[col.map] ?? '';
  }

  getPlaceholder(): string {
    const col = this.selectedColumn();
    if (!col) return 'Search or type...';
    return col.type === 'text' ? `${col.label}: Enter the value...` : '';
  }
}
