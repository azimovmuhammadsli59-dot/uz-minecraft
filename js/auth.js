// Age Selection & User Registration Module (All UI in Uzbek)

import { createDefaultProfile, saveProfile } from './storage.js';

export const AGE_GROUPS = [
  {
    id: '3-5',
    title: '3–5 yosh',
    subtitle: 'Kichkintoylar olami',
    desc: "Rangli bloklar, do'stona hayvonlar, oson qurilish va xavfsiz sehrli orollar.",
    accent: '#22c55e',
    bgGrad: 'linear-gradient(135deg, rgba(34,197,94,0.22), rgba(250,204,21,0.16))',
    svg: `
      <svg viewBox="0 0 180 110" width="170" height="104" aria-hidden="true">
        <rect x="24" y="68" width="34" height="34" rx="4" fill="#22c55e"/>
        <rect x="62" y="68" width="34" height="34" rx="4" fill="#38bdf8"/>
        <rect x="100" y="68" width="34" height="34" rx="4" fill="#f59e0b"/>
        <rect x="44" y="34" width="34" height="34" rx="4" fill="#ec4899"/>
        <rect x="82" y="34" width="34" height="34" rx="4" fill="#facc15"/>
        <g class="voxel-char-float">
          <rect x="122" y="26" width="32" height="32" rx="5" fill="#fb923c"/>
          <rect x="122" y="20" width="9" height="9" rx="2" fill="#f97316"/>
          <rect x="145" y="20" width="9" height="9" rx="2" fill="#f97316"/>
          <rect x="128" y="36" width="5" height="5" fill="#0f172a"/>
          <rect x="143" y="36" width="5" height="5" fill="#0f172a"/>
          <rect x="134" y="44" width="8" height="4" rx="1" fill="#fff7ed"/>
        </g>
      </svg>
    `,
  },
  {
    id: '6-9',
    title: '6–9 yosh',
    subtitle: 'Yosh kashfiyotchilar',
    desc: "Sarguzasht orollari, xazinalar izlash, ferma boshqaruvi va qiziqarli topshiriqlar.",
    accent: '#38bdf8',
    bgGrad: 'linear-gradient(135deg, rgba(56,189,248,0.24), rgba(34,197,94,0.14))',
    svg: `
      <svg viewBox="0 0 180 110" width="170" height="104" aria-hidden="true">
        <rect x="20" y="76" width="140" height="22" rx="4" fill="#16a34a"/>
        <rect x="26" y="44" width="44" height="32" rx="3" fill="#b45309"/>
        <polygon points="22,44 48,20 74,44" fill="#ef4444"/>
        <rect x="42" y="56" width="12" height="20" fill="#fde047"/>
        <g class="voxel-char-float">
          <rect x="108" y="30" width="28" height="28" rx="4" fill="#38bdf8"/>
          <rect x="112" y="58" width="20" height="22" rx="3" fill="#0284c7"/>
          <rect x="114" y="39" width="5" height="5" fill="#090d16"/>
          <rect x="125" y="39" width="5" height="5" fill="#090d16"/>
          <rect x="134" y="48" width="14" height="6" rx="2" fill="#f59e0b"/>
        </g>
      </svg>
    `,
  },
  {
    id: '10-15',
    title: '10–15 yosh',
    subtitle: 'Sarguzasht ustalari',
    desc: "Kun-tun almashinuvi, krafting tizimi, yer osti g'orlari, osmon orollari va omon qolish.",
    accent: '#a855f7',
    bgGrad: 'linear-gradient(135deg, rgba(56,189,248,0.2), rgba(168,85,247,0.22))',
    svg: `
      <svg viewBox="0 0 180 110" width="170" height="104" aria-hidden="true">
        <rect x="18" y="74" width="144" height="24" rx="4" fill="#334155"/>
        <rect x="30" y="38" width="28" height="36" fill="#475569"/>
        <rect x="36" y="46" width="8" height="8" fill="#38bdf8"/>
        <rect x="46" y="56" width="8" height="8" fill="#22c55e"/>
        <g class="voxel-char-float">
          <rect x="92" y="24" width="30" height="30" rx="4" fill="#1e293b" stroke="#38bdf8" stroke-width="2"/>
          <rect x="98" y="34" width="18" height="6" rx="2" fill="#22c55e"/>
          <rect x="96" y="56" width="22" height="20" rx="3" fill="#0f172a"/>
          <rect x="124" y="40" width="24" height="6" rx="2" fill="#f59e0b" transform="rotate(-24 124 40)"/>
        </g>
      </svg>
    `,
  },
  {
    id: '16-20',
    title: '16–20 yosh',
    subtitle: 'Pro Arxitektorlar',
    desc: "Katta ochiq dunyolar, murakkab hunarmandchilik, megapolis qurilishi va qiyin survival.",
    accent: '#f59e0b',
    bgGrad: 'linear-gradient(135deg, rgba(245,158,11,0.22), rgba(239,68,68,0.16))',
    svg: `
      <svg viewBox="0 0 180 110" width="170" height="104" aria-hidden="true">
        <rect x="20" y="78" width="140" height="20" rx="3" fill="#1e293b"/>
        <rect x="28" y="28" width="24" height="50" fill="#334155"/>
        <rect x="33" y="34" width="6" height="8" fill="#f59e0b"/>
        <rect x="42" y="34" width="6" height="8" fill="#38bdf8"/>
        <rect x="58" y="18" width="26" height="60" fill="#475569"/>
        <rect x="63" y="26" width="16" height="6" fill="#38bdf8"/>
        <rect x="63" y="38" width="16" height="6" fill="#f59e0b"/>
        <g class="voxel-char-float">
          <rect x="108" y="26" width="30" height="30" rx="4" fill="#f59e0b"/>
          <rect x="114" y="35" width="18" height="5" fill="#090d16"/>
          <rect x="112" y="58" width="22" height="22" rx="3" fill="#1f2937"/>
        </g>
      </svg>
    `,
  },
];

export function initOnboarding({ onComplete, existingProfile = null }) {
  const welcomeScreen = document.getElementById('welcome-screen');
  const ageStep = document.getElementById('age-step');
  const nameStep = document.getElementById('name-step');
  const ageGrid = document.getElementById('age-cards-grid');
  const selectedAgeSummary = document.getElementById('selected-age-summary');
  const nameForm = document.getElementById('name-form');
  const nameInput = document.getElementById('player-name-input');
  const nameError = document.getElementById('name-error');
  const backBtn = document.getElementById('back-to-age-btn');

  let chosenAge = existingProfile?.ageGroup || null;

  ageGrid.innerHTML = AGE_GROUPS.map(
    (g) => `
      <button type="button" class="age-card" data-age="${g.id}" style="--card-accent: ${g.accent}">
        <div class="age-illustration" style="background: ${g.bgGrad}">
          ${g.svg}
        </div>
        <h3 class="age-card-title">${g.title}</h3>
        <div class="age-card-label">${g.subtitle}</div>
        <p class="age-card-desc">${g.desc}</p>
        <span class="age-card-action">Tanlash</span>
      </button>
    `
  ).join('');

  ageGrid.querySelectorAll('.age-card').forEach((card) => {
    card.addEventListener('click', () => {
      chosenAge = card.dataset.age;
      const meta = AGE_GROUPS.find((a) => a.id === chosenAge);
      selectedAgeSummary.textContent = `Tanlangan yosh toifasi: ${meta.title} · ${meta.subtitle}`;
      ageStep.classList.add('hidden');
      nameStep.classList.remove('hidden');
      if (existingProfile?.name) {
        nameInput.value = existingProfile.name;
      }
      nameError.classList.add('hidden');
      setTimeout(() => nameInput.focus(), 50);
    });
  });

  backBtn.onclick = () => {
    nameStep.classList.add('hidden');
    ageStep.classList.remove('hidden');
  };

  nameForm.onsubmit = (e) => {
    e.preventDefault();
    const cleaned = nameInput.value.trim().replace(/\s+/g, ' ');
    if (cleaned.length < 2) {
      nameError.textContent = "Iltimos, kamida 2 ta harfdan iborat ism kiriting.";
      nameError.classList.remove('hidden');
      return;
    }
    if (!chosenAge) {
      nameStep.classList.add('hidden');
      ageStep.classList.remove('hidden');
      return;
    }

    const profile = existingProfile
      ? { ...existingProfile, name: cleaned, ageGroup: chosenAge }
      : createDefaultProfile(cleaned, chosenAge);
    saveProfile(profile);
    welcomeScreen.classList.add('hidden');
    onComplete(profile);
  };

  ageStep.classList.remove('hidden');
  nameStep.classList.add('hidden');
  welcomeScreen.classList.remove('hidden');
}
