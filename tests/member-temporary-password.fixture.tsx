// Local test harness, never a production route.
import React from 'react';
import { createRoot } from 'react-dom/client';
import { MemberAccount } from '../src/components/members/MemberAccount';
import '../src/styles.css';
createRoot(document.getElementById('root')!).render(<main className="mx-auto max-w-xl p-4"><MemberAccount initialMode="entrar" returnTo="/conta/anuncios" /></main>);
