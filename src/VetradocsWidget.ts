import { LitElement, html, css, unsafeCSS } from 'lit';
import { customElement, property, state, query } from 'lit/decorators.js';
import { restore } from '@orama/plugin-data-persistence';
import { search } from '@orama/orama';

const ICONS = {
    chat: html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="24" height="24"><path d="M12 3l1.45 2.9L16.5 7l-2.05 2.1.5 3.4L12 11l-2.95 1.5.5-3.4L7.5 7l3.05-1.1L12 3z"/></svg>`,
    close: html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="24" height="24"><path d="M6 18L18 6M6 6l12 12"/></svg>`,
    send: html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="24" height="24"><path d="M5 12h14M12 5l7 7-7 7"/></svg>`,
    clear: html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="24" height="24"><path d="M3 6h18M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2m3 0v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6h14z"/></svg>`,
};

@customElement('vetradocs-widget')
export class VetradocsWidget extends LitElement {
    @property({ type: String }) apiEndpoint = '/api/chat';
    @property({ type: String }) indexPath = '/search-index.json';
    @property({ type: String }) title = 'AI Assistant';
    @property({ type: String }) accentColor = '#f97316';
    @property({ type: String }) placeholder = 'Ask a question...';
    @property({ type: String }) position = 'bottom-right';
    @property({ type: String }) apiKey = '';

    @state() private isOpen = false;
    @state() private messages: any[] = [];
    @state() private input = '';
    @state() private loading = false;
    @state() private isFocused = false;

    @query('textarea') private inputElement!: HTMLTextAreaElement;
    @query('.messages') private messagesContainer!: HTMLDivElement;

    private oramaDB: any = null;
    private indexLoaded = false;

    static styles = css`
        :host {
            font-family: system-ui, -apple-system, sans-serif;
            --accent-color: #f97316;
            --bg-color: #1a1a1a;
            --text-color: #ffffff;
            --text-secondary: #a1a1aa;
            --border-color: #27272a;
            z-index: 9999;
        }

        .backdrop {
            position: fixed;
            inset: 0;
            background: rgba(0, 0, 0, 0.5);
            backdrop-filter: blur(4px);
            z-index: 9998;
        }

        .chat-window {
            position: fixed;
            top: 20px;
            bottom: 100px;
            right: 20px;
            width: 400px;
            max-width: calc(100vw - 40px);
            background: var(--bg-color);
            border: 1px solid var(--border-color);
            border-radius: 12px;
            display: flex;
            flex-direction: column;
            z-index: 9999;
            box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04);
            animation: slideIn 0.3s ease;
        }

        @keyframes slideIn {
            from { transform: translateY(20px); opacity: 0; }
            to { transform: translateY(0); opacity: 1; }
        }

        .header {
            padding: 16px;
            border-bottom: 1px solid var(--border-color);
            display: flex;
            justify-content: space-between;
            align-items: center;
            color: var(--text-color);
            font-weight: 600;
        }

        .actions {
            display: flex;
            gap: 8px;
        }

        .icon-btn {
            background: none;
            border: none;
            color: var(--text-secondary);
            cursor: pointer;
            padding: 4px;
            border-radius: 4px;
        }
        .icon-btn:hover {
            color: var(--text-color);
            background: rgba(255,255,255,0.1);
        }

        .messages {
            flex: 1;
            overflow-y: auto;
            padding: 16px;
            display: flex;
            flex-direction: column;
            gap: 16px;
        }

        .message {
            display: flex;
            gap: 8px;
            color: var(--text-color);
            font-size: 14px;
            line-height: 1.5;
        }

        .message.user {
            justify-content: flex-end;
        }

        .message.user .content {
            background: #27272a;
            padding: 8px 12px;
            border-radius: 12px 12px 2px 12px;
        }

        .message.assistant .content {
            flex: 1;
        }

        .input-area {
            padding: 16px;
            border-top: 1px solid var(--border-color);
        }

        .input-wrapper {
            display: flex;
            align-items: flex-end;
            gap: 8px;
            background: #27272a;
            border-radius: 20px;
            padding: 8px 12px;
            border: 1px solid transparent;
        }

        .input-wrapper:focus-within {
            border-color: var(--accent-color);
        }

        textarea {
            flex: 1;
            background: transparent;
            border: none;
            color: var(--text-color);
            resize: none;
            font-family: inherit;
            outline: none;
            font-size: 14px;
            max-height: 100px;
        }

        .send-btn {
            background: var(--accent-color);
            border: none;
            border-radius: 50%;
            width: 32px;
            height: 32px;
            display: flex;
            align-items: center;
            justify-content: center;
            color: white;
            cursor: pointer;
        }
        .send-btn:disabled {
            opacity: 0.5;
            cursor: not-allowed;
        }

        /* Floating Button / Bar */
        .fab {
            position: fixed;
            bottom: 20px;
            right: 20px;
            background: var(--accent-color);
            color: white;
            border: none;
            border-radius: 28px;
            padding: 12px 24px;
            font-weight: 600;
            cursor: pointer;
            box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
            display: flex;
            align-items: center;
            gap: 8px;
            z-index: 9999;
            transition: transform 0.2s;
        }

        .fab:hover {
            transform: scale(1.05);
        }

        .branding {
            font-size: 11px;
            color: var(--text-secondary);
            text-align: center;
            padding: 8px;
            border-top: 1px solid var(--border-color);
        }

        .branding a {
            color: inherit;
            text-decoration: underline;
        }

        .branding a:hover {
            color: var(--accent-color);
        }
    `;

    updated(changedProperties: any) {
        if (changedProperties.has('isOpen') && this.isOpen) {
            this.inputElement?.focus();
            this.scrollToBottom();
        }
        if (changedProperties.has('messages')) {
            this.scrollToBottom();
        }
    }

    private scrollToBottom() {
        if (this.messagesContainer) {
            this.messagesContainer.scrollTop = this.messagesContainer.scrollHeight;
        }
    }

    async connectedCallback() {
        super.connectedCallback();
        this.loadIndex();
        window.addEventListener('keydown', this.handleGlobalKeydown);
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        window.removeEventListener('keydown', this.handleGlobalKeydown);
    }

    private handleGlobalKeydown = (e: KeyboardEvent) => {
        if ((e.ctrlKey || e.metaKey) && e.key === 'i') {
            e.preventDefault();
            this.isOpen = !this.isOpen;
        }
        if (e.key === 'Escape' && this.isOpen) {
            this.isOpen = false;
        }
    };

    private async loadIndex() {
        if (this.indexLoaded) return;
        try {
            const res = await fetch(this.indexPath);
            if (!res.ok) throw new Error('Index not found');
            const data = await res.text();
            this.oramaDB = await restore('json', data);
            this.indexLoaded = true;
        } catch (e) {
            console.error('Vetradocs: Failed to load index', e);
        }
    }

    private async searchDocs(query: string) {
        if (!this.oramaDB) return [];
        try {
            const res = await search(this.oramaDB, { term: query, limit: 3 });
            return res.hits.map((h: any) => h.document);
        } catch (e) {
            return [];
        }
    }

    private async sendMessage() {
        const text = this.input.trim();
        if (!text || this.loading) return;

        this.messages = [...this.messages, { role: 'user', content: text }];
        this.input = '';
        this.loading = true;

        try {
            const docs = await this.searchDocs(text);
            const context = docs.map((d: any) => `Title: ${d.title}\n${d.content}`).join('\n---\n');

            const headers: Record<string, string> = { 'Content-Type': 'application/json' };
            if (this.apiKey) {
                headers['Authorization'] = `Bearer ${this.apiKey}`;
            }

            const res = await fetch(this.apiEndpoint, {
                method: 'POST',
                headers,
                body: JSON.stringify({
                    messages: this.messages,
                    context
                })
            });

            if (!res.ok) throw new Error('API Error');

            const reader = res.body!.getReader();
            const decoder = new TextDecoder();

            const aiMsg = { role: 'assistant', content: '' };
            this.messages = [...this.messages, aiMsg];

            while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                aiMsg.content += decoder.decode(value, { stream: true });
                this.messages = [...this.messages.slice(0, -1), { ...aiMsg }];
            }
        } catch (e) {
            this.messages = [...this.messages, { role: 'assistant', content: 'Error occurred.' }];
        } finally {
            this.loading = false;
        }
    }

    private handleInputKeydown(e: KeyboardEvent) {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            this.sendMessage();
        }
    }

    render() {
        return html`
            <style>
                :host { --accent-color: ${this.accentColor}; }
            </style>
            
            ${!this.isOpen ? html`
                <button class="fab" @click=${() => this.isOpen = true}>
                    Ask AI
                </button>
            ` : html`
                <div class="backdrop" @click=${() => this.isOpen = false}></div>
                <div class="chat-window">
                    <div class="header">
                        <span>${this.title}</span>
                        <div class="actions">
                            <button class="icon-btn" @click=${() => this.messages = []}>${ICONS.clear}</button>
                            <button class="icon-btn" @click=${() => this.isOpen = false}>${ICONS.close}</button>
                        </div>
                    </div>
                    <div class="messages">
                        ${this.messages.length === 0 ? html`<div style="text-align:center; color: var(--text-secondary); margin-top: 40px;">How can I help you?</div>` : ''}
                        ${this.messages.map(m => html`
                            <div class="message ${m.role}">
                                <div class="content">${m.content}</div>
                            </div>
                        `)}
                        ${this.loading ? html`<div style="font-size:12px; color: var(--text-secondary);">Thinking...</div>` : ''}
                    </div>
                    <div class="input-area">
                        <div class="input-wrapper">
                            <textarea
                                .value=${this.input}
                                @input=${(e: any) => this.input = e.target.value}
                                @keydown=${this.handleInputKeydown}
                                placeholder=${this.placeholder}
                                rows="1"
                            ></textarea>
                            <button class="send-btn" ?disabled=${!this.input.trim() || this.loading} @click=${this.sendMessage}>
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M5 12h14M12 5l7 7-7 7"/></svg>
                            </button>
                        </div>
                    </div>
                    <div class="branding">
                        Powered by <a href="https://vectra-docs.vercel.app" target="_blank" rel="noopener noreferrer">Vetradocs</a>
                    </div>
                </div>
            `}
        `;
    }
}
