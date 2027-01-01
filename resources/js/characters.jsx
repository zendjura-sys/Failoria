import { useState } from 'react';
import { heroEmotions, heroMarks, heroRoles, heroes } from './copy';
import { trackEvent } from './firebase';

export default function Characters({ t, lang }) {
    const [activeHero, setActiveHero] = useState(0);
    const [activeEmotion, setActiveEmotion] = useState(0);
    const heroId = heroes[activeHero];
    const currentEmotions = heroEmotions[activeHero];
    const safeEmotionIdx = activeEmotion < currentEmotions.length ? activeEmotion : 0;
    const activePose = currentEmotions[safeEmotionIdx];
    const portrait = '/art/poses/' + heroId + '/' + activePose[0] + '.webp';
    const fallbackPortrait = '/art/' + heroId + '.webp';

    return (
        <section id="characters" className="char-stage" aria-label={t.nav[1]}>
            <div className="char-stage-inner">
                <div className="char-watermark" key={'wm-' + heroId} aria-hidden="true">
                    {heroMarks[activeHero]}
                </div>

                <div className="char-info">
                    <span className="eyebrow-sm">{t.nav[1]}</span>
                    <h2 className="char-name" key={'nm-' + heroId}>{t.names[activeHero]}</h2>
                    <div className="char-role">{heroRoles[activeHero][lang]}</div>
                    <p className="char-bio">{t.bios[activeHero]}</p>

                    <div className="emotion-pills" role="group" aria-label={t.names[activeHero]}>
                        {currentEmotions.map(([pose, ...names], idx) => (
                            <button
                                type="button"
                                key={heroId + '-' + pose}
                                aria-pressed={safeEmotionIdx === idx}
                                className={'emo-pill ' + (safeEmotionIdx === idx ? 'active' : '')}
                                onClick={() => setActiveEmotion(idx)}
                            >
                                {names[lang]}
                            </button>
                        ))}
                    </div>

                    <div className="char-avatars" role="group" aria-label={t.nav[1]}>
                        {heroes.map((id, idx) => (
                            <button
                                type="button"
                                aria-pressed={activeHero === idx}
                                key={id}
                                className={'char-avatar-btn ' + (activeHero === idx ? 'active' : '')}
                                onClick={() => {
                                    setActiveHero(idx);
                                    setActiveEmotion(0);
                                    trackEvent('character_view', { character: id });
                                }}
                            >
                                <span className="avatar-ring">
                                    <img src={'/art/' + id + '.webp'} alt={t.shortNames[idx]} />
                                </span>
                                <small>{t.shortNames[idx]}</small>
                            </button>
                        ))}
                    </div>
                </div>

                <div className="char-portrait">
                    <img
                        key={heroId + '-' + activePose[0]}
                        className="char-pose-img"
                        src={portrait}
                        width="975"
                        height="1066"
                        alt={t.names[activeHero] + ' · ' + activePose[lang + 1]}
                        onError={(e) => {
                            if (!e.currentTarget.src.endsWith(fallbackPortrait)) {
                                e.currentTarget.src = fallbackPortrait;
                            }
                        }}
                    />
                </div>
            </div>
        </section>
    );
}
