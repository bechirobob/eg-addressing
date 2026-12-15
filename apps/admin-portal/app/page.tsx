import { CodeStory } from '../components/home/CodeStory';
import { HomeFooter } from '../components/home/HomeFooter';
import { JourneySection, NeighboursSection, ProblemSection } from '../components/home/HomeSections';
import { LiveCodeMap } from '../components/home/LiveCodeMap';
import { SiteChrome } from '../components/SiteChrome';
import { LocalizedText } from '../components/i18n';

export const dynamic = 'force-dynamic';

const publicServices = [
  { href: '/geotag', label: 'homeRegisterLabel', description: 'homeRegisterDescription', action: 'homeRegisterAction' },
  { href: '/track', label: 'homeTrackLabel', description: 'homeTrackDescription', action: 'homeTrackAction' },
] as const;

/**
 * The public homepage works as the service itself: the hero is a live map of the national grid,
 * and the page below tells how a code is read and how it becomes an address.
 */
export default function HomePage() {
  const publicApiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL ?? '';

  return (
    <SiteChrome
      apiBaseUrl={publicApiBaseUrl}
      title="National Addressing Platform"
      titleKey="homeTitle"
      subtitle="Use this service to register a location, check an official address code, or track a submitted request."
      subtitleKey="homeSubtitle"
      hero={<LiveCodeMap apiBaseUrl={publicApiBaseUrl} />}
      footer={<HomeFooter />}
    >
      <ProblemSection />
      <CodeStory />
      <NeighboursSection />
      <JourneySection />

      <section className="home-services" aria-label="Public addressing services">
        {publicServices.map((service) => (
          <a key={service.href} className="home-service" href={service.href}>
            <span className="home-service-title">
              <LocalizedText k={service.label} />
            </span>
            <span className="home-service-copy">
              <LocalizedText k={service.description} />
            </span>
            <span className="home-service-action">
              <LocalizedText k={service.action} />
            </span>
          </a>
        ))}
      </section>
    </SiteChrome>
  );
}
