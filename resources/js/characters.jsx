import { useState } from 'react';
import { heroEmotions, heroMarks, heroRoles, heroes } from './copy';
import { trackEvent } from './firebase';

export default function Characters({ t, lang }) {
    const [activeHero, setActiveHero] = useState(0);
    const [activeEmotion, setActiveEmotion] = useState(0);
    const currentEmotions = heroEmotions[activeHero];
    const portrait = '/art/poses/' + heroes[activeHero] + '/' + currentEmotions[activeEmotion][0] + '.webp';

    return (
        <section id="characters" className="char-stage" aria-label={t.nav[1]}>
            <div className="char-stage-inner">
                <div className="char-watermark" key={'wm-' + heroes[activeHero]} aria-hidden="true">
                    {heroMarks[activeHero]}
                </div>

                <div className="char-info">
                    <span className="eyebrow-sm">{t.nav[1]}</span>
                    <h2 className="char-name" key={'nm-' + heroes[activeHero]}>{t.names[activeHero]}</h2>
                    <div className="char-role">{heroRoles[activeHero][lang]}</div>
                    <p className="char-bio">{t.bios[activeHero]}</p>

                    <div className="emotion-pills">
                        {currentEmotions.map(([pose, ...names], idx) => (
                            <button
                                type="button"
                                key={pose}
                                aria-pressed={activeEmotion === idx}
                                className={'emo-pill ' + (activeEmotion === idx ? 'active' : '')}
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

                <div className="char-portrait" key={heroes[activeHero]}>
                    <img src={portrait} width="975" height="1066" alt={t.names[activeHero] + ' · ' + currentEmotions[activeEmotion][lang + 1]} />
                </div>
            </div>
        </section>
    );
}
