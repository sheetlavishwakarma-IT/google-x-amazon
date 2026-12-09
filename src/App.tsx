import { useEffect, useRef, useState } from 'react';
import {
  CurioArcEngine,
  STORY_PURPOSE_SLIDES,
  StoryPurposeSlide,
} from './engine/storyEngine';

export function App() {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [slide, setSlide] = useState<StoryPurposeSlide>(
    STORY_PURPOSE_SLIDES[0]
  );

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const engine = new CurioArcEngine(el, (nextSlide) => {
      setSlide(nextSlide);
    });

    return () => {
      engine.dispose();
    };
  }, []);

  return (
    <main className="studio-viewport">
      {/* Subtle architectural watermark behind the horizon */}
      <div className="sky-backdrop-purpose" aria-live="polite">
        <div key={slide.phase} className="purpose-editorial">
          <div className="purpose-eyebrow">
            <span
              className="purpose-dot"
              style={{ backgroundColor: slide.accent }}
            />
            <span>{slide.eyebrow}</span>
          </div>

          <h1 className="purpose-headline">
            {slide.headline}{' '}
            <span className="purpose-highlight">{slide.highlight}</span>
          </h1>

          <p className="purpose-subcopy">{slide.purpose}</p>

          <div className="purpose-step-bar" aria-hidden="true">
            {STORY_PURPOSE_SLIDES.map((s) => (
              <span
                key={s.phase}
                className={`purpose-step-seg ${
                  s.phase <= slide.phase ? 'is-lit' : ''
                }`}
                style={
                  s.phase === slide.phase
                    ? { backgroundColor: slide.accent }
                    : undefined
                }
              />
            ))}
          </div>
        </div>
      </div>

      {/* Full-Screen 3D/4D Scene */}
      <div
        ref={stageRef}
        className="studio-canvas"
        aria-label="4D animation showing Google rolling forward, a human worker loading it into an Amazon Prime truck, and the truck writing amazon to illustrate how search meets delivery"
      />
    </main>
  );
}

export default App;
