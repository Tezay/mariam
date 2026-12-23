import type { ReactNode } from 'react';
import { Link } from 'react-router';
import type { FooterLinks } from '@/lib/runtime-config';
import { DisplayButton } from './display/DisplayButton';

const LINK = 'py-3 hover:text-site-text';

export function PublicFooter({ links, children }: { links: FooterLinks; children?: ReactNode }) {
  return (
    <footer className="border-t border-site-line">
      <div className="mx-auto flex max-w-[1200px] flex-col items-center gap-3.5 px-4 py-6 lg:flex-row lg:justify-between lg:px-6 lg:py-5">
        {children}
        <div className="flex flex-wrap justify-center gap-x-4 whitespace-nowrap text-xs text-site-subtle lg:w-full lg:justify-between lg:text-[0.8125rem]">
          <a href="https://mariam.app" target="_blank" rel="noopener noreferrer" className={LINK}>
            Alimenté par mariam.app
          </a>
          <span className="flex flex-wrap justify-center gap-x-4">
            {links.legalNotice && (
              <a
                href={links.legalNotice}
                target="_blank"
                rel="noopener noreferrer"
                className={LINK}
              >
                Mentions légales
              </a>
            )}
            {links.accessibility && (
              <a
                href={links.accessibility}
                target="_blank"
                rel="noopener noreferrer"
                className={LINK}
              >
                Accessibilité
              </a>
            )}
            <Link to="/privacy" className={LINK}>
              Confidentialité
            </Link>
            <DisplayButton variant="link" />
          </span>
        </div>
      </div>
    </footer>
  );
}
