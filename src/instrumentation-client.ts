import { initBotId } from 'botid/client/core';

// Paths must match the routes that call guardRequest() (src/lib/edgeGuard.ts).
initBotId({
  protect: [
    { path: '/api/vote', method: 'POST' },
    { path: '/api/propose', method: 'POST' },
    { path: '/api/volunteer', method: 'POST' },
    { path: '/api/chat', method: 'POST' },
    { path: '/api/issue/analysis', method: 'POST' },
    { path: '/api/ballot/anonymous-vote', method: 'POST' },
    { path: '/api/dao/attest', method: 'POST' },
    { path: '/api/dao/testers', method: 'POST' },
    { path: '/api/dao/testers', method: 'PATCH' },
  ],
});
