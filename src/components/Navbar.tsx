import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Menu, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  DAX_EASE,
  DAX_SPRING_SNAPPY,
  DaxMagneticButton,
} from './motion/MotionPrimitives';

export type AppRoute =
  | 'landing'
  | 'starter'
  | 'pro'
  | 'studio'
  | 'academy'
  | 'pricing'
  | 'login'
  | 'register'
  | 'reset'
  | 'dashboard'
  | 'admin';

interface NavbarProps {
  currentRoute: AppRoute;
  onNavigate: (route: AppRoute, hash?: string) => void;
}

export function Navbar({ currentRoute, onNavigate }: NavbarProps) {
  const { user, authReady, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleNavClick = (route: AppRoute, hash?: string) => {
    setMobileOpen(false);
    onNavigate(route, hash);
  };

  const navLinks: { label: string; route: AppRoute; hash?: string; active?: boolean }[] = [
    { label: 'Início', route: 'landing', hash: 'inicio', active: currentRoute === 'landing' },
    { label: 'Plano PRO', route: 'pro', active: currentRoute === 'pro' },
    { label: 'Planos', route: 'pricing', active: currentRoute === 'pricing' },
    { label: 'Academy', route: 'academy', active: currentRoute === 'academy' },
    { label: 'FAQ', route: 'landing', hash: 'faq' },
  ];

  const isHydratingToken = !authReady && !user;

  return (
    <header className="sticky top-0 z-40 border-b border-zinc-800/85 bg-[#090B0F]/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-8 px-6">
        {/* Zone 1: Single text wordmark */}
        <a
          href="#inicio"
          onClick={(e) => {
            e.preventDefault();
            handleNavClick('landing', 'inicio');
          }}
          className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 transition-opacity hover:opacity-90"
        >
          daxSites
        </a>

        {/* Zone 2: 5 concise single-line nav links */}
        <nav
          aria-label="Navegação principal"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-zinc-300"
        >
          {navLinks.map((link) => (
            <a
              key={link.label}
              href={link.hash ? `#${link.hash}` : '#planos'}
              data-active={link.active ? 'true' : undefined}
              onClick={(e) => {
                e.preventDefault();
                handleNavClick(link.route, link.hash);
              }}
              className={`dax-nav-link whitespace-nowrap shrink-0 transition-colors duration-150 hover:text-white ${
                link.active ? 'text-white' : ''
              }`}
            >
              {link.label}
            </a>
          ))}
        </nav>

        {/* Zone 3: Auth link + 1 Primary CTA */}
        <div className="hidden md:flex items-center gap-5 shrink-0">
          {isHydratingToken ? (
            <div className="h-9 w-36 rounded-lg dax-shimmer border border-zinc-800" aria-hidden="true" />
          ) : user ? (
            <>
              <button
                type="button"
                onClick={() => logout()}
                className="text-sm font-medium text-zinc-300 transition-colors duration-150 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sair
              </button>
              <DaxMagneticButton
                type="button"
                onClick={() => handleNavClick('dashboard')}
                className="dax-btn dax-btn-primary rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1D4ED8] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Acessar painel
              </DaxMagneticButton>
            </>
          ) : (
            <>
              <a
                href="#entrar"
                onClick={(e) => {
                  e.preventDefault();
                  handleNavClick('login');
                }}
                className="dax-nav-link text-sm font-medium text-zinc-300 transition-colors duration-150 hover:text-white whitespace-nowrap shrink-0"
              >
                Entrar
              </a>
              <DaxMagneticButton
                type="button"
                onClick={() => handleNavClick('register')}
                className="dax-btn dax-btn-primary rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1D4ED8] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Começar agora
              </DaxMagneticButton>
            </>
          )}
        </div>

        {/* Mobile Menu Trigger */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          aria-label={mobileOpen ? 'Fechar menu' : 'Abrir menu'}
          className="dax-btn md:hidden inline-flex h-11 w-11 items-center justify-center rounded-lg border border-zinc-800 bg-[#111318] text-zinc-200 hover:bg-[#1B1F28] cursor-pointer"
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={mobileOpen ? 'close' : 'open'}
              initial={{ opacity: 0, rotate: -45, scale: 0.85 }}
              animate={{ opacity: 1, rotate: 0, scale: 1 }}
              exit={{ opacity: 0, rotate: 45, scale: 0.85 }}
              transition={DAX_SPRING_SNAPPY}
              className="inline-flex"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </motion.span>
          </AnimatePresence>
        </button>
      </div>

      {/* Animated Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.24, ease: DAX_EASE }}
            className="md:hidden overflow-hidden border-t border-zinc-800 bg-[#111318]"
          >
            <div className="px-6 py-5 space-y-4">
              <nav aria-label="Navegação mobile" className="flex flex-col gap-1 text-base text-zinc-200">
                {navLinks.map((link, idx) => (
                  <motion.a
                    key={link.label}
                    href={link.hash ? `#${link.hash}` : '#planos'}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.2, delay: idx * 0.035, ease: DAX_EASE }}
                    onClick={(e) => {
                      e.preventDefault();
                      handleNavClick(link.route, link.hash);
                    }}
                    className="py-2 hover:text-white transition-colors"
                  >
                    {link.label}
                  </motion.a>
                ))}
              </nav>
              <div className="pt-3 border-t border-zinc-800 flex flex-col gap-3">
                {user ? (
                  <>
                    <button
                      type="button"
                      onClick={() => handleNavClick('dashboard')}
                      className="dax-btn dax-btn-primary w-full rounded-lg bg-[#2563EB] px-4 py-3 text-sm font-semibold text-white cursor-pointer"
                    >
                      Acessar painel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileOpen(false);
                        logout();
                      }}
                      className="dax-btn w-full rounded-lg border border-zinc-700 bg-[#1B1F28] px-4 py-3 text-sm font-medium text-zinc-200 hover:bg-[#242934] cursor-pointer"
                    >
                      Sair
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => handleNavClick('register')}
                      className="dax-btn dax-btn-primary w-full rounded-lg bg-[#2563EB] px-4 py-3 text-sm font-semibold text-white cursor-pointer"
                    >
                      Começar agora
                    </button>
                    <button
                      type="button"
                      onClick={() => handleNavClick('login')}
                      className="dax-btn w-full rounded-lg border border-zinc-700 bg-[#1B1F28] px-4 py-3 text-sm font-medium text-zinc-200 hover:bg-[#242934] cursor-pointer"
                    >
                      Entrar
                    </button>
                  </>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
