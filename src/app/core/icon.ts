import { Component, ElementRef, inject, input, effect } from '@angular/core';
import {
  createElement,
  ArrowRight,
  Eye,
  EyeOff,
  UserRound,
  LockKeyhole,
  Wrench,
  LogOut,
  Boxes,
  Users,
  Plus,
  Pencil,
  Trash2,
  CarFront,
  Euro,
  ClipboardList,
  LayoutDashboard,
  RefreshCw,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Search,
  X,
  TriangleAlert,
  ListFilter,
  ShieldCheck,
} from 'lucide';

const icons = {
  ArrowRight,
  Eye,
  EyeOff,
  UserRound,
  LockKeyhole,
  Wrench,
  LogOut,
  Boxes,
  Users,
  Plus,
  Pencil,
  Trash2,
  CarFront,
  Euro,
  ClipboardList,
  LayoutDashboard,
  RefreshCw,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Search,
  X,
  TriangleAlert,
  ListFilter,
  ShieldCheck,
};
export type SymbolName = keyof typeof icons;

@Component({ selector: 'wm-icon', template: '', host: { 'aria-hidden': 'true' } })
export class Icon {
  readonly name = input.required<SymbolName>();
  private host = inject(ElementRef<HTMLElement>);
  constructor() {
    effect(() => this.host.nativeElement.replaceChildren(createElement(icons[this.name()])));
  }
}
