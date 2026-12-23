// Stands in for Anthropic's API, so that a real Claude Code can be driven in the
// CI without an account: every message gets the same short answer. Runs inside
// the app's container, see ci-real-terminal.mjs.
//
// Usage: node fake-claude-api.mjs PORT
// GET /sent: what the user has written in the current conversation, as JSON.
import http from 'node:http';

let sent = [];

// Claude Code adds its own reminders to a message as further text blocks.
const userTexts = (messages) => messages.filter(message => message.role === 'user')
    .flatMap(({ content }) => typeof content === 'string' ? [content] : content.map(block => block.text || ''))
    .map(text => text.trim())
    .filter(text => text && !text.startsWith('<system-reminder>'));

http.createServer((req, res) => {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
        const json = (value) => {
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify(value));
        };
        if (req.url === '/sent') return json(sent);
        if (req.url.includes('count_tokens')) return json({ input_tokens: 5 });
        if (!req.url.startsWith('/v1/messages')) return json({});

        const { model, messages, tools } = JSON.parse(body);
        // Requests without tools are Claude Code's own, for the title and so on.
        if (tools && tools.length) sent = userTexts(messages);
        res.setHeader('Content-Type', 'text/event-stream');
        const event = (type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
        event('message_start', { message: { id: 'msg_1', type: 'message', role: 'assistant', model, content: [],
            stop_reason: null, stop_sequence: null, usage: { input_tokens: 5, output_tokens: 1 } } });
        event('content_block_start', { index: 0, content_block: { type: 'text', text: '' } });
        event('content_block_delta', { index: 0, delta: { type: 'text_delta', text: 'Reply done.' } });
        event('content_block_stop', { index: 0 });
        event('message_delta', { delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 5 } });
        event('message_stop', {});
        res.end();
    });
}).listen(Number(process.argv[2]), '127.0.0.1');
