import { expect, test } from '@playwright/test';
import type { Level } from '@cozy-room-sort/schemas';
import { levelScreen } from './helpers.ts';

declare global { interface Window { __EDITEUR__?: { niveau(): Level; verdict(): string } } }

// Éditeur de niveaux, au doigt en 390×844 : toucher deux objets les échange, « Jouer » lance la partie sur CE niveau.
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

test('éditeur : deux objets touchés puis « Jouer » lancent la partie sur le niveau retouché', async ({ page }, info) => {
    test.skip(info.project.name !== 'chromium-mobile', 'Éditeur tactile : 390×844, un seul moteur');
    const erreurs: string[] = [];
    page.on('pageerror', e => erreurs.push(e.message));
    await page.goto('./editeur.html?test=1');
    await expect(page.locator('#niveau option')).not.toHaveCount(0);
    expect(await page.locator('#niveau option').count()).toBeGreaterThanOrEqual(5);
    await expect(page.locator('#verdict')).toContainText('Solution unique');

    // Occupation : l'éditeur remplit l'écran sans défiler ; cibles tactiles d'au moins 44 px.
    const occupation = await page.evaluate(() => {
        const r = document.querySelector('.editeur')!.getBoundingClientRect();
        return { part: (r.width * r.height) / (innerWidth * innerHeight), defile: document.documentElement.scrollHeight > innerHeight + 1,
            large: document.documentElement.scrollWidth > innerWidth };
    });
    expect(occupation.part).toBeGreaterThanOrEqual(0.95);
    expect(occupation.defile).toBe(false);
    expect(occupation.large).toBe(false);
    for (const cible of await page.locator('.editeur button, .editeur select, [data-objet]').all()) {
        const b = await cible.boundingBox();
        expect(Math.min(b?.width ?? 0, b?.height ?? 0)).toBeGreaterThanOrEqual(44);
    }

    // Un objet du dessus et un objet d'une autre catégorie : toucher l'un puis l'autre les échange.
    const avant = await page.evaluate(() => window.__EDITEUR__!.niveau());
    const dessus = avant.objects.find(o => o.blockedBy.length === 0)!;
    const autre = avant.objects.find(o => o.category !== dessus.category)!;
    await page.locator(`[data-objet="${dessus.id}"]`).tap();
    await page.locator(`[data-objet="${autre.id}"]`).tap();
    await expect.poll(() => page.evaluate(id => window.__EDITEUR__!.niveau().objects.find(o => o.id === id)?.asset, dessus.id))
        .toBe(autre.asset);
    const edite = await page.evaluate(() => window.__EDITEUR__!.niveau());
    expect(edite.objects.find(o => o.id === autre.id)?.category).toBe(dessus.category);
    await page.screenshot({ path: info.outputPath('editeur-390x844.png') });

    await page.locator('#jouer').tap();
    await page.waitForURL(/[?&]niveau=/u);
    await expect(levelScreen(page)).toHaveAttribute('data-level', avant.id);
    await expect(levelScreen(page)).toHaveAttribute('data-ready', 'true', { timeout: 20_000 });
    // Le nom porte « ✦ » (hors Latin-1) : l'encodage utf8 de « Jouer » est éprouvé.
    await expect(page.locator('h1')).toContainText('✦');
    await expect(page.locator('h1')).toContainText('(retouché)');
    const image = await page.evaluate(id => window.__cozy?.images().find(i => i.id === id)?.frame ?? null, dessus.id);
    expect(image).toBe(`sprite-${autre.asset}`);
    await page.screenshot({ path: info.outputPath('partie-niveau-edite-390x844.png') });
    expect(erreurs).toEqual([]);
});
