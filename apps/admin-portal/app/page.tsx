import { GateScene, PlateScene, type Gate } from '../components/HomeScenes';
import { SiteChrome } from '../components/SiteChrome';
import { LocalizedText } from '../components/i18n';

export const dynamic = 'force-dynamic';

const operatingStages = ['stageCitizenCapture', 'stageOperatorReview', 'stageFieldVerification', 'stageOfficialPublication'] as const;

const publicServices = [
  { href: '/geotag', label: 'homeRegisterLabel', description: 'homeRegisterDescription', action: 'homeRegisterAction' },
  { href: '/track', label: 'homeTrackLabel', description: 'homeTrackDescription', action: 'homeTrackAction' },
] as const;

// Three neighbouring homes, each with its own gate. Their codes are real spots in Malabo about
// 10 m apart, west to east, so only the last digits change from home to home. The middle one is
// read out in the section below.
const HERO_SCENE = {
  src: '/images/home-homes.webp',
  size: [1920, 1024] as [number, number],
  gates: [
    { x: 1041, y: 570, w: 175, h: 206, code: 'BI-CNZA-6845' },
    { x: 1379, y: 570, w: 193, h: 206, code: 'BI-CNZA-6847' },
    { x: 1697, y: 570, w: 195, h: 206, code: 'BI-CNZA-6849' },
  ] satisfies Gate[],
};

// Wide screens show the scene behind the title; narrower ones show it as a band under the
// code check, so the motion is never hidden behind the text.
function HomeHero() {
  return (
    <header className="home-hero">
      <GateScene className="home-hero-scene" {...HERO_SCENE} view={[0, 240, 1920, 784]} align="xMaxYMid" origin={[1460, 680]} fontSize={24} />
      <div className="home-hero-inner">
        <h1>
          <LocalizedText k="homeTitle" />
        </h1>
        <form className="hero-check" action="/issue" method="get" role="search" aria-label="Check an address code">
          <label className="hero-check-label" htmlFor="hero-code">
            Address code
          </label>
          <div className="hero-check-row">
            <input id="hero-code" name="code" type="text" autoComplete="off" autoCapitalize="characters" spellCheck={false} required />
            <button className="hero-check-button" type="submit">
              <LocalizedText k="homeCheckLabel" />
            </button>
          </div>
        </form>
        <p className="home-hero-lead">
          <LocalizedText k="homeSubtitle" />
        </p>
      </div>
      <GateScene className="home-hero-band" {...HERO_SCENE} view={[0, 400, 1920, 560]} align="xMaxYMid" origin={[1453, 680]} fontSize={30} />
    </header>
  );
}

export default function HomePage() {
  const publicApiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL ?? '';

  return (
    <SiteChrome
      apiBaseUrl={publicApiBaseUrl}
      title="National Addressing Platform"
      titleKey="homeTitle"
      subtitle="Use this service to register a location, check an official address code, or track a submitted request."
      subtitleKey="homeSubtitle"
      hero={<HomeHero />}
    >
      <section className="home-read" aria-labelledby="read-heading">
        <h2 id="read-heading">How to read an address code</h2>
        <p className="home-read-intro">Read it left to right. Each part narrows the place down, from the region to a spot 5 metres across.</p>
        <p className="home-read-code">
          <span className="code-part-region">BI</span>
          <span className="code-part-dash">-</span>
          <span className="code-part-area">CNZA</span>
          <span className="code-part-dash">-</span>
          <span className="code-part-spot">6847</span>
        </p>
        <dl className="home-read-parts">
          <div>
            <dt>BI</dt>
            <dd>The region: Bioko. RM is Río Muni and AN is Annobón.</dd>
          </div>
          <div>
            <dt>CNZA</dt>
            <dd>The area, 500 metres across</dd>
          </div>
          <div>
            <dt>6847</dt>
            <dd>The spot, 5 metres across</dd>
          </div>
        </dl>
      </section>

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

      <section className="home-workflow" aria-labelledby="workflow-heading">
        <PlateScene
          className="home-workflow-photo"
          src="/images/home-gate.webp"
          size={[1536, 1024]}
          plate={{ left: 690, right: 770, middle: 361 }}
          code="RM-PEVE-1160"
          label="A garden gate with the address code RM-PEVE-1160 on the plate beside it"
        />
        <div className="home-workflow-copy">
          <h2 id="workflow-heading">
            <LocalizedText k="homeWorkflowTitle" />
          </h2>
          <p>
            <LocalizedText k="officialRecordExplanation" />
          </p>
          <ol className="home-steps">
            {operatingStages.map((stage, index) => (
              <li key={stage}>
                <span className="home-step-number" aria-hidden="true">{index + 1}</span>
                <LocalizedText k={stage} />
              </li>
            ))}
          </ol>
        </div>
      </section>

    </SiteChrome>
  );
}
