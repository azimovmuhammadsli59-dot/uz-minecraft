// User Profile, Stats, Achievements & Profile Editor

import { AGE_GROUPS } from './auth.js';
import { saveProfile, loadWorldsMeta } from './storage.js';

export const ACHIEVEMENTS = [
  { id: 'first_game', title: 'Birinchi qadam', desc: "Birinchi 3D o'yinni boshlang", check: (p) => p.stats.gamesPlayed >= 1, reward: 30 },
  { id: 'builder_25', title: 'Yosh quruvchi', desc: "25 ta blok joylashtiring", check: (p) => p.stats.blocksPlaced >= 25, reward: 50 },
  { id: 'architect_100', title: 'Mohir me\'mor', desc: "100 ta blok joylashtiring", check: (p) => p.stats.blocksPlaced >= 100, reward: 120 },
  { id: 'crafter_5', title: 'Hunarmand', desc: "5 ta buyum krafting qiling", check: (p) => p.stats.itemsCrafted >= 5, reward: 60 },
  { id: 'mission_3', title: 'Missiya ustasi', desc: "3 ta missiyani bajaring", check: (p) => p.stats.missionsCompleted >= 3, reward: 100 },
  { id: 'world_saver', title: 'Dunyo yaratuvchisi', desc: "Shaxsiy dunyongizni saqlang", check: (p) => p.stats.worldsCreated >= 1, reward: 50 },
];

export function evaluateAchievements(profile) {
  const newlyUnlocked = [];
  for (const ach of ACHIEVEMENTS) {
    if (!profile.achievements.includes(ach.id) && ach.check(profile)) {
      profile.achievements.push(ach.id);
      profile.coins += ach.reward;
      newlyUnlocked.push(ach);
    }
  }
  if (newlyUnlocked.length > 0) {
    saveProfile(profile);
  }
  return newlyUnlocked;
}

export function renderProfileView(container, profile, allGames, { onProfileUpdated, onOpenOnboarding, onLaunchGame }) {
  const ageInfo = AGE_GROUPS.find((a) => a.id === profile.ageGroup) || AGE_GROUPS[1];
  const worldsCount = loadWorldsMeta().length;
  const favGames = allGames.filter((g) => profile.favorites.includes(g.id));

  container.innerHTML = `
    <div class="profile-card">
      <h2>Shaxsiy ma'lumotlar</h2>
      <p class="meta-line">${ageInfo.title} · ${ageInfo.subtitle} · ${profile.coins} Tanga</p>

      <form id="profile-edit-form" class="new-world-form" style="margin-top: 14px;">
        <label class="field-label">
          Foydalanuvchi ismi
          <input id="edit-profile-name" type="text" maxlength="24" value="${escapeHtml(profile.name)}" required />
        </label>
        <label class="field-label">
          Yosh toifasi
          <select id="edit-profile-age">
            ${AGE_GROUPS.map(
              (g) => `<option value="${g.id}" ${g.id === profile.ageGroup ? 'selected' : ''}>${g.title} (${g.subtitle})</option>`
            ).join('')}
          </select>
        </label>
        <div class="view-actions" style="margin-top: 6px;">
          <button type="submit" class="btn btn-primary">O'zgarishlarni saqlash</button>
          <button type="button" id="reopen-welcome-btn" class="btn btn-secondary">Yosh tanlash ekranini ochish</button>
        </div>
      </form>

      <div class="profile-stats-grid">
        <div class="hero-stat-item">
          <span class="hero-stat-value tabular-nums">${profile.stats.gamesPlayed}</span>
          <span class="hero-stat-label">O'ynalgan o'yinlar</span>
        </div>
        <div class="hero-stat-item">
          <span class="hero-stat-value tabular-nums">${worldsCount}</span>
          <span class="hero-stat-label">Saqlangan dunyolar</span>
        </div>
        <div class="hero-stat-item">
          <span class="hero-stat-value tabular-nums">${profile.stats.blocksPlaced}</span>
          <span class="hero-stat-label">Qo'yilgan bloklar</span>
        </div>
        <div class="hero-stat-item">
          <span class="hero-stat-value tabular-nums">${profile.stats.missionsCompleted}</span>
          <span class="hero-stat-label">Bajarilgan missiyalar</span>
        </div>
      </div>
    </div>

    <div class="profile-card">
      <h2>Yutuqlar (${profile.achievements.length} / ${ACHIEVEMENTS.length})</h2>
      <div class="achievements-list">
        ${ACHIEVEMENTS.map((a) => {
          const unlocked = profile.achievements.includes(a.id);
          return `
            <div class="achievement-item ${unlocked ? 'unlocked' : ''}">
              <strong>${a.title}</strong>
              <p class="meta-line" style="margin: 4px 0 0;">${a.desc}</p>
              <span class="meta-line" style="color: ${unlocked ? '#22c55e' : '#94a3b8'};">
                ${unlocked ? 'Ochilgan' : `Mukofot: +${a.reward} Tanga`}
              </span>
            </div>
          `;
        }).join('')}
      </div>

      <h2 style="margin-top: 24px;">Sevimli o'yinlar (${favGames.length})</h2>
      ${
        favGames.length === 0
          ? `<p class="meta-line">Hali sevimli o'yinlar tanlanmagan. O'yin kartasidagi yurakcha tugmasini bosing.</p>`
          : `<div class="view-actions" style="margin-top: 10px;">
              ${favGames
                .map(
                  (g) => `<button type="button" class="btn btn-secondary btn-compact fav-launch-btn" data-game-id="${g.id}">${escapeHtml(g.title)}</button>`
                )
                .join('')}
            </div>`
      }
    </div>
  `;

  container.querySelector('#profile-edit-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const newName = container.querySelector('#edit-profile-name').value.trim().replace(/\s+/g, ' ');
    const newAge = container.querySelector('#edit-profile-age').value;
    if (newName.length < 2) return;
    profile.name = newName;
    profile.ageGroup = newAge;
    saveProfile(profile);
    onProfileUpdated(profile);
  });

  container.querySelector('#reopen-welcome-btn').addEventListener('click', () => {
    onOpenOnboarding();
  });

  container.querySelectorAll('.fav-launch-btn').forEach((btn) => {
    btn.addEventListener('click', () => onLaunchGame(btn.dataset.gameId));
  });
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
