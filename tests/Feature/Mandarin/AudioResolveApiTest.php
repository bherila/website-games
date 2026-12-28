<?php

namespace Tests\Feature\Mandarin;

use App\Jobs\Mandarin\GenerateMandarinAudioJob;
use App\Models\Mandarin\MandarinAudioAsset;
use App\Models\User;
use App\Services\Games\Mandarin\Audio\AudioAssetService;
use App\Services\Games\Mandarin\Audio\AudioRecipe;
use App\Services\Games\Mandarin\Course\CourseRepository;
use App\Services\Games\Mandarin\Speech\SpeechProviderException;
use App\Services\Games\Mandarin\Speech\SpeechRequest;
use App\Services\Games\Mandarin\Speech\SynthesizedAudio;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\Storage;
use Illuminate\Testing\TestResponse;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

class AudioResolveApiTest extends MandarinTestCase
{
    private const IDENTITY = ['courseId' => 'mandarin-foundations', 'contentVersion' => '1.1.1'];

    private const HELLO = ['sourceKind' => 'utterance', 'sourceId' => '01a', 'variant' => 'normal'];

    protected function setUp(): void
    {
        parent::setUp();
        $this->importCourse();
    }

    private function resolve(?User $user, array $sources): TestResponse
    {
        $request = $this->withHeaders(['Accept' => 'application/json']);
        if ($user !== null) {
            $request = $request->actingThroughIdentityProvider($user);
        }

        return $request->postJson('/api/games/mandarin/audio/resolve', self::IDENTITY + ['sources' => $sources]);
    }

    public function test_guest_gets_cache_hits_only_and_never_triggers_generation(): void
    {
        Bus::fake();
        $this->resolve(null, [self::HELLO])->assertOk()
            ->assertJsonPath('results.0.state', 'unavailable')
            ->assertJsonPath('results.0.code', 'not_generated');
        $this->resolve(null, [['sourceKind' => 'utterance', 'sourceId' => 'nope', 'variant' => 'normal']])
            ->assertOk()->assertJsonPath('results.0.state', 'failed')->assertJsonPath('results.0.code', 'unknown_source');
        Bus::assertNothingDispatched();
        $this->assertSame(0, MandarinAudioAsset::query()->count());
    }

    public function test_signed_in_player_who_is_not_an_administrator_gets_cache_hits_only(): void
    {
        Bus::fake();
        $player = User::factory()->create();
        $this->resolve($player, [self::HELLO, ['sourceKind' => 'utterance', 'sourceId' => '01a', 'variant' => 'slow']])->assertOk()
            ->assertJsonPath('results.0.state', 'unavailable')
            ->assertJsonPath('results.0.code', 'not_generated')
            ->assertJsonPath('results.1.code', 'not_generated');
        Bus::assertNothingDispatched();
        $this->assertSame(0, MandarinAudioAsset::query()->count());

        // A line an administrator generated is a cache hit for the same player.
        $requestId = (int) $this->resolve(User::factory()->administrator()->create(), [self::HELLO])->assertStatus(202)->json('results.0.requestId');
        $this->app->make(AudioAssetService::class)->generate($requestId);
        $this->resolve($player, [self::HELLO])->assertOk()->assertJsonPath('results.0.state', 'ready');
    }

    public function test_a_failed_line_is_retried_only_for_an_administrator(): void
    {
        Bus::fake([GenerateMandarinAudioJob::class]);
        $this->speech->behaviour = fn (SpeechRequest $r) => new SpeechProviderException('provider_unavailable', 'boom', true);
        $admin = User::factory()->administrator()->create();
        $id = (int) $this->resolve($admin, [self::HELLO])->json('results.0.requestId');
        $this->app->make(AudioAssetService::class)->generate($id);
        Bus::assertDispatchedTimes(GenerateMandarinAudioJob::class, 1);

        $this->resolve(User::factory()->create(), [self::HELLO])->assertOk()->assertJsonPath('results.0.code', 'not_generated');
        $this->assertSame('failed', MandarinAudioAsset::query()->findOrFail($id)->state);
        Bus::assertDispatchedTimes(GenerateMandarinAudioJob::class, 1);

        $this->resolve($admin, [self::HELLO])->assertStatus(202)->assertJsonPath('results.0.requestId', (string) $id);
        Bus::assertDispatchedTimes(GenerateMandarinAudioJob::class, 2);
    }

    public function test_generation_disabled_is_reported_honestly(): void
    {
        config()->set('mandarin.speech.generation_enabled', false);
        $this->resolve(User::factory()->administrator()->create(), [self::HELLO])->assertOk()
            ->assertJsonPath('results.0.state', 'unavailable')
            ->assertJsonPath('results.0.code', 'generation_disabled');
    }

    public function test_request_validation_bounds(): void
    {
        $user = User::factory()->administrator()->create();
        $this->resolve($user, array_fill(0, 17, self::HELLO))->assertStatus(422);
        $this->resolve($user, [['sourceKind' => 'text', 'sourceId' => 'x', 'variant' => 'normal']])->assertStatus(422);
        $this->actingThroughIdentityProvider($user)->postJson('/api/games/mandarin/audio/resolve', ['courseId' => 'mandarin-foundations', 'contentVersion' => '9.9.9', 'sources' => [self::HELLO]])->assertStatus(422);
    }

    public function test_support_audio_uses_the_versioned_glossary_text(): void
    {
        Bus::fake([GenerateMandarinAudioJob::class]);
        $user = User::factory()->administrator()->create();
        $support = ['sourceKind' => 'support', 'sourceId' => 'please', 'variant' => 'normal'];
        $requestId = (int) $this->resolve($user, [$support])->assertStatus(202)
            ->assertJsonPath('results.0.source', $support)
            ->json('results.0.requestId');

        $this->app->make(AudioAssetService::class)->generate($requestId);

        $this->assertSame('请', $this->speech->requests[0]->text);
        $this->assertSame('narrator', $this->speech->requests[0]->role);
        $this->resolve(null, [$support])->assertOk()->assertJsonPath('results.0.state', 'ready');
        $this->resolve($user, [['sourceKind' => 'support', 'sourceId' => 'missing', 'variant' => 'normal']])
            ->assertOk()->assertJsonPath('results.0.code', 'unknown_source');
    }

    public function test_unit_lesson_audio_is_generated_once_for_everyone_and_reuses_a_course_recording(): void
    {
        Bus::fake([GenerateMandarinAudioJob::class]);
        $admin = User::factory()->administrator()->create();
        $line = ['sourceKind' => 'unit', 'sourceId' => 'line-hello-all', 'variant' => 'normal'];
        $this->resolve(null, [$line])->assertOk()->assertJsonPath('results.0.code', 'not_generated');

        $requestId = (int) $this->resolve($admin, [$line])->assertStatus(202)->json('results.0.requestId');
        $this->app->make(AudioAssetService::class)->generate($requestId);
        $this->assertSame('你们好！', $this->speech->requests[0]->text);
        $this->resolve(null, [$line])->assertOk()->assertJsonPath('results.0.state', 'ready');

        // The same text spoken by the course is the same clip.
        $service = $this->app->make(AudioAssetService::class);
        $course = $this->app->make(CourseRepository::class)->publishedOrFail();
        $this->assertSame(
            $service->recipeFor($course, ['sourceKind' => 'target', 'sourceId' => 'hello', 'variant' => 'normal'])->hash,
            $service->recipeFor($course, ['sourceKind' => 'unit', 'sourceId' => 'hello', 'variant' => 'normal'])->hash,
        );

        foreach ([['line-missing', 'normal'], ['hello', 'slow']] as [$id, $variant]) {
            $this->resolve($admin, [['sourceKind' => 'unit', 'sourceId' => $id, 'variant' => $variant]])
                ->assertOk()->assertJsonPath('results.0.code', 'unknown_source');
        }
    }

    public function test_miss_is_claimed_once_then_generated_stored_and_served(): void
    {
        Bus::fake([GenerateMandarinAudioJob::class]);
        $user = User::factory()->administrator()->create();
        $first = $this->resolve($user, [self::HELLO])->assertStatus(202)->assertJsonPath('results.0.state', 'queued');
        $requestId = $first->json('results.0.requestId');
        // Concurrent identical miss: same row, no second job.
        $this->resolve($user, [self::HELLO])->assertStatus(202)->assertJsonPath('results.0.requestId', $requestId);
        Bus::assertDispatchedTimes(GenerateMandarinAudioJob::class, 1);
        $this->assertSame(1, MandarinAudioAsset::query()->count());

        // Polling never enqueues.
        $this->getJson("/api/games/mandarin/audio/requests/{$requestId}")->assertOk()->assertJsonPath('state', 'queued');
        Bus::assertDispatchedTimes(GenerateMandarinAudioJob::class, 1);

        // Worker runs.
        $this->app->make(AudioAssetService::class)->generate((int) $requestId);
        $asset = MandarinAudioAsset::query()->findOrFail($requestId);
        $this->assertSame('ready', $asset->state);
        $this->assertSame('local', $asset->disk);
        $this->assertNotNull($asset->object_key);
        $this->assertSame(hash('sha256', Storage::disk('local')->get($asset->object_key)), $asset->content_hash);
        $this->assertCount(1, $this->speech->requests);
        $this->assertSame('你好。', $this->speech->requests[0]->text);
        $this->assertSame('guide', $this->speech->requests[0]->role);

        $ready = $this->getJson("/api/games/mandarin/audio/requests/{$requestId}")->assertOk()
            ->assertJsonPath('state', 'ready')
            ->assertJsonPath('provenance', 'synthesized_speech')
            ->assertJsonPath('contentType', 'audio/mpeg');
        $url = $ready->json('url');
        $this->assertStringContainsString("/media/games/mandarin/{$requestId}/{$asset->content_hash}.mp3", $url);

        // Cache hit for a guest with generation disabled and no provider calls.
        config()->set('mandarin.speech.generation_enabled', false);
        $this->resolve(null, [self::HELLO])->assertOk()->assertJsonPath('results.0.state', 'ready')->assertJsonPath('results.0.url', $url);
        $this->assertCount(1, $this->speech->requests);

        // Media route: bytes, type, immutable caching, Range support, wrong hash 404.
        $media = $this->get($url)->assertOk()->assertHeader('Content-Type', 'audio/mpeg')->assertHeader('Accept-Ranges', 'bytes');
        $this->assertStringContainsString('immutable', (string) $media->headers->get('Cache-Control'));
        /** @var BinaryFileResponse $binary */
        $binary = $media->baseResponse;
        $this->assertStringStartsWith('ID3', (string) $binary->getFile()->getContent());
        $this->get($url, ['Range' => 'bytes=0-2'])->assertStatus(206);
        $this->get(str_replace($asset->content_hash, str_repeat('0', 64), $url))->assertNotFound();
    }

    public function test_normal_and_slow_are_distinct_identities_but_the_same_text_dedupes(): void
    {
        Bus::fake();
        $user = User::factory()->administrator()->create();
        $this->resolve($user, [self::HELLO, ['sourceKind' => 'utterance', 'sourceId' => '01a', 'variant' => 'slow']])->assertStatus(202);
        $this->assertSame(2, MandarinAudioAsset::query()->count());
        // Target "hello" reads 你好 without the full stop, so it is its own recipe; a second utterance with identical text would share.
        $service = $this->app->make(AudioAssetService::class);
        $course = $this->app->make(CourseRepository::class)->publishedOrFail();
        $a = $service->recipeFor($course, self::HELLO);
        $b = $service->recipeFor($course, ['sourceKind' => 'utterance', 'sourceId' => '01a', 'variant' => 'slow']);
        $c = $service->recipeFor($course, ['sourceKind' => 'target', 'sourceId' => 'hello', 'variant' => 'normal']);
        $this->assertNotSame($a->hash, $b->hash);
        $this->assertNotSame($a->hash, $c->hash);
        $bare = AudioRecipe::speech($this->speech->recipe(new SpeechRequest('你好。', 'normal', 'guide')), '你好。');
        $this->assertSame($bare->hash, $a->hash, 'role and variant labels must not change identity');
        $this->assertSame($bare->hash, $bare->withRole('friend')->hash);
        $this->assertSame($bare->hash, AudioRecipe::speech($this->speech->recipe(new SpeechRequest('你好。', 'normal', 'friend')), ' 你好。 ')->hash, 'whitespace normalisation');
    }

    public function test_sfx_is_rendered_procedurally_without_a_provider_or_budget(): void
    {
        config()->set('mandarin.speech.generation_enabled', false);
        $user = User::factory()->administrator()->create();
        $response = $this->resolve($user, [['sourceKind' => 'sfx', 'sourceId' => 'ui-tap', 'variant' => 'default']])->assertStatus(202);
        $id = (int) $response->json('results.0.requestId');
        $this->app->make(AudioAssetService::class)->generate($id);
        $asset = MandarinAudioAsset::query()->findOrFail($id);
        $this->assertSame('ready', $asset->state);
        $this->assertSame('audio/wav', $asset->content_type);
        $this->assertSame('procedural', $asset->provider);
        $this->assertGreaterThan(0, $asset->duration_ms);
        $this->assertCount(0, $this->speech->requests);
        $this->getJson("/api/games/mandarin/audio/requests/{$id}")->assertJsonPath('provenance', 'procedural_sfx');
    }

    public function test_provider_failure_is_retryable_then_exhausts(): void
    {
        config()->set('mandarin.audio.max_attempts', 2);
        $this->speech->behaviour = fn (SpeechRequest $r) => new SpeechProviderException('provider_unavailable', 'boom', true);
        $user = User::factory()->administrator()->create();
        $service = $this->app->make(AudioAssetService::class);
        $id = (int) $this->resolve($user, [self::HELLO])->json('results.0.requestId');
        $service->generate($id);
        $this->getJson("/api/games/mandarin/audio/requests/{$id}")->assertJsonPath('state', 'failed')->assertJsonPath('retryable', true)->assertJsonPath('code', 'provider_unavailable');
        // Explicit retry re-queues the same row.
        $this->resolve($user, [self::HELLO])->assertStatus(202)->assertJsonPath('results.0.requestId', (string) $id);
        $service->generate($id);
        $this->getJson("/api/games/mandarin/audio/requests/{$id}")->assertJsonPath('state', 'failed')->assertJsonPath('retryable', false);
        $this->resolve($user, [self::HELLO])->assertOk()->assertJsonPath('results.0.state', 'failed')->assertJsonPath('results.0.retryable', false);
        $this->assertSame(2, MandarinAudioAsset::query()->findOrFail($id)->attempts);
    }

    public function test_invalid_provider_output_budget_and_storage_failures_never_publish_ready(): void
    {
        $user = User::factory()->administrator()->create();
        $service = $this->app->make(AudioAssetService::class);

        $this->speech->behaviour = fn (SpeechRequest $r) => new SynthesizedAudio('{"error":"not audio"}', 'audio/mpeg', 'mp3', 3);
        $id = (int) $this->resolve($user, [self::HELLO])->json('results.0.requestId');
        $service->generate($id);
        $this->assertSame('failed', MandarinAudioAsset::query()->findOrFail($id)->state);
        $this->assertStringContainsString('invalid audio', (string) MandarinAudioAsset::query()->findOrFail($id)->error_message);

        $this->speech->behaviour = null;
        config()->set('mandarin.speech.daily_character_budget', 1);
        $slow = (int) $this->resolve($user, [['sourceKind' => 'utterance', 'sourceId' => '01a', 'variant' => 'slow']])->json('results.0.requestId');
        $service->generate($slow);
        $this->assertSame('budget_exhausted', MandarinAudioAsset::query()->findOrFail($slow)->error_code);

        config()->set('mandarin.speech.daily_character_budget', 5000);
        config()->set('mandarin.media_disk', 'does-not-exist');
        $target = (int) $this->resolve($user, [['sourceKind' => 'target', 'sourceId' => 'hello', 'variant' => 'normal']])->json('results.0.requestId');
        $service->generate($target);
        $this->assertSame('storage_unavailable', MandarinAudioAsset::query()->findOrFail($target)->error_code);
        $this->assertSame(0, MandarinAudioAsset::query()->where('state', 'ready')->count());
    }

    public function test_budget_exhaustion_defers_without_spending_attempts(): void
    {
        Bus::fake([GenerateMandarinAudioJob::class]);
        config()->set('mandarin.audio.max_attempts', 2);
        config()->set('mandarin.speech.daily_character_budget', 1);
        $user = User::factory()->administrator()->create();
        $service = $this->app->make(AudioAssetService::class);
        $id = (int) $this->resolve($user, [self::HELLO])->json('results.0.requestId');
        for ($i = 0; $i < 3; $i++) {
            $service->generate($id);
            $asset = MandarinAudioAsset::query()->findOrFail($id);
            $this->assertSame('failed', $asset->state);
            $this->assertSame('budget_exhausted', $asset->error_code);
            $this->assertSame(0, $asset->attempts, 'a deferred clip must not consume provider attempts');
            $this->resolve($user, [self::HELLO])->assertStatus(202)->assertJsonPath('results.0.state', 'queued');
        }
        $this->assertCount(0, $this->speech->requests);
        config()->set('mandarin.speech.daily_character_budget', 5000);
        $this->app->make(AudioAssetService::class)->generate($id);
        $this->assertSame('ready', MandarinAudioAsset::query()->findOrFail($id)->state);
    }

    public function test_generation_refuses_when_provider_configuration_drifted_from_the_queued_recipe(): void
    {
        Bus::fake([GenerateMandarinAudioJob::class]);
        $user = User::factory()->administrator()->create();
        $service = $this->app->make(AudioAssetService::class);
        $id = (int) $this->resolve($user, [self::HELLO])->json('results.0.requestId');
        $this->speech->voice = 'Different';
        $service->generate($id);
        $asset = MandarinAudioAsset::query()->findOrFail($id);
        $this->assertSame('failed', $asset->state);
        $this->assertSame('unsupported_voice', $asset->error_code);
        $this->assertStringContainsString('voice', (string) $asset->error_message);
        $this->assertCount(0, $this->speech->requests, 'no synthesis under a mismatched recipe');
        // The current configuration resolves to a new identity; the stale row stays failed and non-retryable.
        $this->resolve($user, [self::HELLO])->assertStatus(202);
        $this->assertSame(2, MandarinAudioAsset::query()->count());
        $this->resolve($user, [self::HELLO]);
        $this->assertSame('failed', MandarinAudioAsset::query()->findOrFail($id)->state);
    }

    public function test_expired_lease_is_recovered_only_by_the_explicit_command_and_a_missing_object_invalidates_ready(): void
    {
        Bus::fake([GenerateMandarinAudioJob::class]);
        $user = User::factory()->administrator()->create();
        $id = (int) $this->resolve($user, [self::HELLO])->json('results.0.requestId');
        MandarinAudioAsset::query()->whereKey($id)->update(['state' => 'generating', 'lease_token' => 'stale', 'lease_expires_at' => now()->subMinute(), 'attempts' => 1]);
        // Poll reports generating and does not touch the row.
        $this->getJson("/api/games/mandarin/audio/requests/{$id}")->assertJsonPath('state', 'generating');
        $this->artisan('mandarin:audio:recover --dry-run')->assertSuccessful()->expectsOutputToContain('1 expired lease(s); 1 to requeue');
        $this->assertSame('generating', MandarinAudioAsset::query()->findOrFail($id)->state);
        $this->artisan('mandarin:audio:recover --execute')->assertSuccessful();
        $this->assertSame('queued', MandarinAudioAsset::query()->findOrFail($id)->state);
        Bus::assertDispatchedTimes(GenerateMandarinAudioJob::class, 2);

        // Stale worker publishing with an old token is ignored.
        $service = $this->app->make(AudioAssetService::class);
        $service->generate($id);
        $asset = MandarinAudioAsset::query()->findOrFail($id);
        $this->assertSame('ready', $asset->state);
        Storage::disk('local')->delete((string) $asset->object_key);
        $this->getJson("/api/games/mandarin/audio/requests/{$id}")->assertJsonPath('state', 'failed')->assertJsonPath('code', 'asset_missing');
        $this->get("/media/games/mandarin/{$id}/{$asset->content_hash}.mp3")->assertNotFound();
        $this->resolve($user, [self::HELLO])->assertStatus(202)->assertJsonPath('results.0.state', 'queued');
    }

    public function test_public_disk_url_is_used_when_configured_otherwise_a_temporary_url(): void
    {
        config()->set('filesystems.disks.s3.url', 'https://games-assets.example.test');
        Storage::fake('s3', ['url' => 'https://games-assets.example.test']);
        config()->set('mandarin.media_disk', 's3');
        $user = User::factory()->administrator()->create();
        $service = $this->app->make(AudioAssetService::class);
        $id = (int) $this->resolve($user, [self::HELLO])->json('results.0.requestId');
        $service->generate($id);
        $asset = MandarinAudioAsset::query()->findOrFail($id);
        $this->assertSame('s3', $asset->disk);
        $ready = $this->getJson("/api/games/mandarin/audio/requests/{$id}")->assertJsonPath('state', 'ready');
        $this->assertSame('https://games-assets.example.test/'.$asset->object_key, $ready->json('url'));
        $this->assertNull($ready->json('expiresAt'));
        $this->assertStringContainsString(substr((string) $asset->content_hash, 0, 12), (string) $asset->object_key);

        config()->set('filesystems.disks.s3.url', null);
        Storage::disk('s3')->buildTemporaryUrlsUsing(fn (string $path, \DateTimeInterface $expiration): string => 'https://signed.example.test/'.$path.'?exp='.$expiration->getTimestamp());
        $signed = $this->getJson("/api/games/mandarin/audio/requests/{$id}")->assertJsonPath('state', 'ready');
        $this->assertStringStartsWith('https://signed.example.test/', (string) $signed->json('url'));
        $this->assertNotNull($signed->json('expiresAt'));
    }

    public function test_unreachable_storage_never_demotes_a_ready_row_or_regenerates(): void
    {
        Bus::fake([GenerateMandarinAudioJob::class]);
        $user = User::factory()->administrator()->create();
        $service = $this->app->make(AudioAssetService::class);
        $id = (int) $this->resolve($user, [self::HELLO])->json('results.0.requestId');
        $service->generate($id);
        $this->assertSame('ready', MandarinAudioAsset::query()->findOrFail($id)->state);
        // Point the row at a disk that cannot be queried at all.
        MandarinAudioAsset::query()->whereKey($id)->update(['disk' => 'does-not-exist']);
        $this->resolve($user, [self::HELLO])->assertOk()
            ->assertJsonPath('results.0.state', 'failed')
            ->assertJsonPath('results.0.code', 'storage_unavailable')
            ->assertJsonPath('results.0.retryable', true);
        $this->getJson("/api/games/mandarin/audio/requests/{$id}")->assertJsonPath('code', 'storage_unavailable');
        $row = MandarinAudioAsset::query()->findOrFail($id);
        $this->assertSame('ready', $row->state, 'a transient storage error must not demote the row');
        $this->assertSame(1, MandarinAudioAsset::query()->count());
        Bus::assertDispatchedTimes(GenerateMandarinAudioJob::class, 1);
    }

    public function test_warm_command_uses_the_same_resolver(): void
    {
        Bus::fake([GenerateMandarinAudioJob::class]);
        $this->artisan('mandarin:audio:warm --node=s1n1 --variant=normal --dry-run')
            ->assertSuccessful()
            ->expectsOutputToContain('source(s)')
            ->expectsOutputToContain('missing');
        $this->artisan('mandarin:audio:warm --node=s4n2 --variant=both --support --dry-run')
            ->assertSuccessful()
            ->expectsOutputToContain('support:please:normal')
            ->expectsOutputToContain('support:again:slow')
            ->expectsOutputToContain('support:one-time:slow');
        $this->assertSame(0, MandarinAudioAsset::query()->count());
        Bus::assertNothingDispatched();
        $this->artisan('mandarin:audio:warm --node=s1n1 --variant=normal --execute --sfx')->assertSuccessful();
        $this->assertGreaterThan(8, MandarinAudioAsset::query()->count());
        $this->assertSame(4, MandarinAudioAsset::query()->where('kind', 'sfx')->count());
    }

    public function test_warm_dry_run_reports_a_ready_row_with_a_missing_object_as_missing(): void
    {
        Bus::fake([GenerateMandarinAudioJob::class]);
        $user = User::factory()->administrator()->create();
        $service = $this->app->make(AudioAssetService::class);
        $id = (int) $this->resolve($user, [self::HELLO])->json('results.0.requestId');
        $service->generate($id);
        $asset = MandarinAudioAsset::query()->findOrFail($id);

        $this->artisan('mandarin:audio:warm --node=s1n1 --variant=normal --dry-run')
            ->assertSuccessful()
            ->expectsOutputToContain('utterance:01a:normal ready');

        Storage::disk((string) $asset->disk)->delete((string) $asset->object_key);

        $this->artisan('mandarin:audio:warm --node=s1n1 --variant=normal --dry-run')
            ->assertSuccessful()
            ->expectsOutputToContain('utterance:01a:normal missing')
            ->expectsOutputToContain('asset_missing');
        $this->assertSame(MandarinAudioAsset::STATE_READY, $asset->fresh()->state, 'dry-run must remain read-only');
    }

    public function test_doctor_runs_and_reports(): void
    {
        $this->artisan('mandarin:audio:doctor')->expectsOutputToContain('provider');
    }
}
