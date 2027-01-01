import { render, type VNode } from 'preact';
import { act } from 'preact/test-utils';

/**
 * Just enough of a page for Preact to draw on, so that a test can press what a
 * player presses. What it looks like is for a real browser to say.
 */
export class Mark {
  /** What Preact makes new marks with. */
  readonly ownerDocument = PAPER;
  readonly localName: string;
  parentNode: Mark | null = null;
  childNodes: Mark[] = [];
  data = '';
  value = '';
  attributes = new Map<string, unknown>();
  style = { setProperty() {} };
  private listeners = new Map<string, (event: object) => unknown>();

  constructor(name: string) {
    this.localName = name;
  }
  get firstChild(): Mark | null {
    return this.childNodes[0] ?? null;
  }
  get nextSibling(): Mark | null {
    const beside = this.parentNode?.childNodes ?? [];
    return beside[beside.indexOf(this) + 1] ?? null;
  }
  insertBefore(mark: Mark, next: Mark | null) {
    mark.remove();
    mark.parentNode = this;
    this.childNodes.splice(next ? this.childNodes.indexOf(next) : this.childNodes.length, 0, mark);
  }
  remove() {
    this.parentNode?.childNodes.splice(this.parentNode.childNodes.indexOf(this), 1);
    this.parentNode = null;
  }
  setAttribute(name: string, value: unknown) {
    this.attributes.set(name, value);
  }
  removeAttribute(name: string) {
    this.attributes.delete(name);
  }
  addEventListener(name: string, listener: (event: object) => unknown) {
    this.listeners.set(name, listener);
  }

  scrollIntoView() {}
  focus() {}

  get text(): string {
    return this.data + this.childNodes.map((mark) => mark.text).join('');
  }
  get all(): Mark[] {
    return [this, ...this.childNodes.flatMap((mark) => mark.all)];
  }
  hear(event: string) {
    return this.listeners.get(event)?.call(this, { currentTarget: this, preventDefault() {} });
  }
}

const PAPER = {
  createElementNS: (_: string, name: string) => new Mark(name),
  createTextNode: (data: string) => Object.assign(new Mark('#text'), { data }),
};

/** Draw a view, and draw it again after everything that is done to it, as the game does on every tick. */
export function draw(view: () => VNode) {
  const root = new Mark('div');
  const redraw = (deed: () => unknown = () => {}) =>
    act(async () => {
      await deed();
      render(view(), root as unknown as Element);
    });
  const button = (words: string): Mark => {
    const found = root.all.find((mark) => mark.localName === 'button' && mark.text.startsWith(words));
    if (!found) throw new Error(`Nothing to press says "${words}".`);
    return found;
  };
  const field = (id: string): Mark => root.all.find((mark) => mark.attributes.get('id') === id)!;
  return {
    redraw,
    button,
    field,
    /** Everything that can be read, in order. */
    text: () => root.text,
    /** Everything there is, for a test that asks for more than words. */
    all: () => root.all,
    /** A button that is switched off does nothing, and one in a form sends it. */
    async press(words: string) {
      const pressed = button(words);
      if (pressed.attributes.get('disabled')) return;
      let form: Mark | null = pressed.attributes.get('type') === 'submit' ? pressed : null;
      while (form && form.localName !== 'form') form = form.parentNode;
      await redraw(() => (form ? form.hear('submit') : pressed.hear('click')));
    },
    async type(id: string, words: string) {
      field(id).value = words;
      await redraw(() => field(id).hear('input'));
    },
  };
}
