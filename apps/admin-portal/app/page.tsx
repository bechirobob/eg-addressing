import { CodeStory } from '../components/home/CodeStory';
import { HomeFooter } from '../components/home/HomeFooter';
import { JourneySection, NeighboursSection, ProblemSection, SolutionSection } from '../components/home/HomeSections';
import { LiveCodeMap } from '../components/home/LiveCodeMap';
import { PlateShowcase } from '../components/home/PlateShowcase';
import { SiteChrome } from '../components/SiteChrome';

export const dynamic = 'force-dynamic';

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
      <SolutionSection />
      <PlateShowcase />
      <CodeStory />
      <NeighboursSection />
      <JourneySection />
    </SiteChrome>
  );
}
