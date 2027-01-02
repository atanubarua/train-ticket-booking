import type { NestExpressApplication } from '@nestjs/platform-express';
import { createApp } from './support/create-app.js';
import { signIn, type TestUser } from './support/users.js';

const karim = { name: 'Karim Uddin', sampleId: 'DEMO-1' };

describe('Saved passengers (e2e)', () => {
  let app: NestExpressApplication;
  let user: TestUser;
  let stranger: TestUser;

  beforeAll(async () => {
    app = await createApp();
    stranger = await signIn(app);
  });
  beforeEach(async () => {
    user = await signIn(app);
  });
  afterAll(() => app.close());

  const add = async (details = karim) =>
    (await user.send('post', '/passengers', details).expect(201)).body;
  const list = async (who = user) =>
    (await who.send('get', '/passengers').expect(200)).body;

  it('adds, lists, edits and deletes a passenger', async () => {
    const saved = await add();
    expect(saved).toEqual({ id: expect.any(String), ...karim });
    await add({ name: ' Ayesha ', sampleId: 'DEMO-2' });
    expect((await list()).map(({ name }: any) => name)).toEqual([
      'Ayesha',
      'Karim Uddin',
    ]);

    const changed = { name: 'Karim Ahmed', sampleId: 'DEMO-3' };
    await user
      .send('put', `/passengers/${saved.id}`, changed)
      .expect(200, { id: saved.id, ...changed });
    expect(await list()).toContainEqual({ id: saved.id, ...changed });

    await user.send('delete', `/passengers/${saved.id}`).expect(204);
    expect(await list()).toHaveLength(1);
  });

  it('hides passengers of other users', async () => {
    const { id } = await add();
    expect(await list(stranger)).toEqual([]);
    const edit = await stranger
      .send('put', `/passengers/${id}`, karim)
      .expect(404);
    expect(edit.body.code).toBe('PASSENGER_NOT_FOUND');
    await stranger.send('delete', `/passengers/${id}`).expect(404);
    expect(await list()).toHaveLength(1);
  });

  it.each(['1990123456789', 'A01234567', 'DEMO-1990123456789', '', undefined])(
    'rejects an ID that could be real: %s',
    async (sampleId) => {
      const { body } = await user
        .send('post', '/passengers', { name: 'Karim', sampleId })
        .expect(400);
      expect(body.details[0].message).toContain('Never enter a real ID number');
    },
  );

  it.each(['', '  ', 'a\u0000b', 'x'.repeat(101)])(
    'rejects the name %j',
    async (name) => {
      await user.send('post', '/passengers', { ...karim, name }).expect(400);
    },
  );

  it('rejects an address that is not an ID', async () => {
    await user.send('delete', '/passengers/1').expect(400);
  });

  it('stops at 50 passengers', async () => {
    for (let i = 0; i < 50; i++) await add();
    const { body } = await user.send('post', '/passengers', karim).expect(409);
    expect(body.code).toBe('TOO_MANY_PASSENGERS');
  });
});
