import type { ReactNode } from 'react';

import { LocalizedText } from './i18n';
import type { DictionaryKey } from './i18n';
import { RoleAwareChrome } from './RoleAwareChrome';
type ServiceMeta = {
  key: string;
  labelKey: DictionaryKey;
  highlightKeys: DictionaryKey[];
};

function serviceMetaForTitle(title: string): ServiceMeta {
  const normalized = title.toLowerCase();
  if (normalized.includes('national addressing platform')) {
    return { key: 'platform', labelKey: 'servicePlatformLabel', highlightKeys: ['servicePlatform1', 'servicePlatform2', 'servicePlatform3'] };
  }
  if (normalized.includes('signage') || normalized.includes('location review')) {
    return { key: 'signage', labelKey: 'serviceSignageLabel', highlightKeys: ['serviceSignage1', 'serviceSignage2', 'serviceSignage3'] };
  }
  if (normalized.includes('verification') || normalized.includes('evidence')) {
    return { key: 'verification', labelKey: 'serviceEvidenceLabel', highlightKeys: ['serviceEvidence1', 'serviceEvidence2', 'serviceEvidence3'] };
  }
  if (normalized.includes('check address code') || normalized.includes('code status') || normalized.includes('extract') || normalized.includes('address proof')) {
    return { key: 'code', labelKey: 'serviceCodeLabel', highlightKeys: ['serviceCode1', 'serviceCode2', 'serviceCode3'] };
  }
  if (normalized.includes('territory')) {
    return { key: 'territory', labelKey: 'serviceTerritoryLabel', highlightKeys: ['serviceTerritory1', 'serviceTerritory2', 'serviceTerritory3'] };
  }
  if (normalized.includes('registry') || normalized.includes('case files')) {
    return { key: 'registry', labelKey: 'serviceRegistryLabel', highlightKeys: ['serviceRegistry1', 'serviceRegistry2', 'serviceRegistry3'] };
  }
  if (normalized.includes('report')) {
    return { key: 'reports', labelKey: 'serviceReportsLabel', highlightKeys: ['serviceReports1', 'serviceReports2', 'serviceReports3'] };
  }
  if (normalized.includes('publication') || normalized.includes('intake')) {
    return { key: 'publication', labelKey: 'servicePublicationLabel', highlightKeys: ['servicePublication1', 'servicePublication2', 'servicePublication3'] };
  }
  if (normalized.includes('field')) {
    return { key: 'field', labelKey: 'serviceFieldLabel', highlightKeys: ['serviceField1', 'serviceField2', 'serviceField3'] };
  }
  if (normalized.includes('sign-in')) {
    return { key: 'access', labelKey: 'serviceAccessLabel', highlightKeys: ['serviceAccess1', 'serviceAccess2', 'serviceAccess3'] };
  }
  return { key: 'location', labelKey: 'serviceLocationLabel', highlightKeys: ['serviceLocation1', 'serviceLocation2', 'serviceLocation3'] };
}

type SiteChromeProps = {
  title: string;
  subtitle: string;
  /** Kept for callers; the page head no longer prints a label above the title. */
  eyebrow?: string;
  titleKey?: DictionaryKey;
  subtitleKey?: DictionaryKey;
  eyebrowKey?: DictionaryKey;
  apiBaseUrl: string;
  skipSessionLookup?: boolean;
  /** Replaces the standard page head, for pages that open with their own hero. */
  hero?: ReactNode;
  /** Replaces the standard footer bar, for the homepage's full footer. */
  footer?: ReactNode;
  children: ReactNode;
};

export function SiteChrome({ title, subtitle, titleKey, subtitleKey, apiBaseUrl, skipSessionLookup = false, hero, footer, children }: SiteChromeProps) {
  const serviceMeta = serviceMetaForTitle(title);
  const deploymentLabel = process.env.NEXT_PUBLIC_DEPLOYMENT_LABEL || 'Controlled staging';
  const showStagingNotice = process.env.NEXT_PUBLIC_APP_ENV !== 'production';

  const pageHead = hero ?? (
    <header className="page-head">
      <h1>{titleKey ? <LocalizedText k={titleKey} /> : title}</h1>
      <p className="page-head-subtitle">{subtitleKey ? <LocalizedText k={subtitleKey} /> : subtitle}</p>
    </header>
  );

  return (
    <main className={`page-shell page-shell-${serviceMeta.key}`}>
      <a className="skip-link" href="#main-content">Skip to main content</a>
      {showStagingNotice ? (
        <aside className="staging-notice" aria-label="Staging environment notice">
          <strong>Staging. Not an official production record.</strong>
          <span>{deploymentLabel}. Records here are for controlled pilot review and are not final government publication.</span>
        </aside>
      ) : null}
      <RoleAwareChrome apiBaseUrl={apiBaseUrl} skipSessionLookup={skipSessionLookup} pageHead={pageHead}>
        <div id="main-content" className="desktop-main-content">
          {children}
        </div>
      </RoleAwareChrome>
      {footer ?? (
        <footer className="site-footer">
          <div className="site-footer-inner">
            <span>
              EG Addressing · <LocalizedText k="republic" />
            </span>
            <span>Developed by BeCoreOps</span>
          </div>
        </footer>
      )}
    </main>
  );
}
