<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ProblemException;
use App\Http\Controllers\Controller;
use App\Http\Requests\LoginRequest;
use App\Http\Requests\RegisterRequest;
use App\Models\Company;
use App\Models\RefreshToken;
use App\Models\User;
use App\Services\AuditService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Spatie\Permission\Models\Role;

class AuthController extends Controller
{
    public function __construct(private readonly AuditService $audit) {}

    public function register(RegisterRequest $request): JsonResponse
    {
        $user = DB::transaction(function () use ($request): User {
            $data = $request->safe()->only(['name', 'email', 'phone', 'password']);
            $data['email'] = strtolower($data['email']);

            $user = User::query()->create($data);

            Role::query()->firstOrCreate(['name' => 'client', 'guard_name' => 'web']);
            $user->assignRole('client');

            return $user;
        });

        $this->audit->log($user, 'auth.register', 'user', $user->public_id);

        return response()->json($this->tokenResponse($user, 'web', $request), 201);
    }

    public function login(LoginRequest $request): JsonResponse
    {
        $email = strtolower((string) $request->validated('email'));
        $user = User::query()->whereRaw('LOWER(email) = ?', [$email])->first();

        if (! $user || ! $user->is_active || ! Hash::check($request->validated('password'), $user->password)) {
            throw new ProblemException(
                'invalid_credentials',
                401,
                'Email atau password tidak valid.',
                'Authentication Failed'
            );
        }

        $user->update(['last_login_at' => now()]);
        $this->audit->log($user, 'auth.login', 'user', $user->public_id);

        return response()->json(
            $this->tokenResponse($user, $request->validated('device_name', 'web'), $request)
        );
    }

    public function refresh(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'refresh_token' => ['required', 'string', 'min:32'],
        ]);

        $hash = hash('sha256', $validated['refresh_token']);
        $stored = RefreshToken::query()->where('token_hash', $hash)->first();

        if (! $stored) {
            throw new ProblemException('invalid_refresh_token', 401, 'Refresh token tidak valid.', 'Unauthorized');
        }

        // Reuse detection (PRD M1 BE-AUTH-03): revoking the whole family if a revoked token is reused
        if ($stored->revoked_at !== null) {
            RefreshToken::query()
                ->where('family_id', $stored->family_id)
                ->whereNull('revoked_at')
                ->update(['revoked_at' => now()]);

            $this->audit->log($stored->user, 'auth.refresh_reuse_detected', 'refresh_token_family', $stored->family_id);

            throw new ProblemException(
                'refresh_token_reused',
                401,
                'Refresh token sudah pernah digunakan. Seluruh sesi keluarga token telah dicabut demi keamanan.',
                'Token Reuse Detected'
            );
        }

        if ($stored->expires_at->isPast()) {
            $stored->update(['revoked_at' => now()]);
            throw new ProblemException('refresh_token_expired', 401, 'Refresh token sudah kedaluwarsa.', 'Unauthorized');
        }

        $user = $stored->user;
        if (! $user || ! $user->is_active) {
            throw new ProblemException('account_inactive', 403, 'Akun tidak aktif.', 'Forbidden');
        }

        $stored->update(['revoked_at' => now()]);

        return response()->json(
            $this->tokenResponse($user, 'web', $request, $stored->family_id)
        );
    }

    public function logout(Request $request): JsonResponse
    {
        $token = $request->user()?->currentAccessToken();
        if ($token) {
            $token->delete();
        }

        if ($request->filled('refresh_token')) {
            $hash = hash('sha256', (string) $request->input('refresh_token'));
            RefreshToken::query()
                ->where('token_hash', $hash)
                ->whereNull('revoked_at')
                ->update(['revoked_at' => now()]);
        }

        $this->audit->log($request->user(), 'auth.logout', 'user', $request->user()?->public_id ?? '');

        return response()->json(['message' => 'Berhasil logout.']);
    }

    public function me(Request $request): JsonResponse
    {
        $user = $request->user()->load('notificationPreferences');

        return response()->json([
            'id' => $user->id,
            'public_id' => $user->public_id,
            'name' => $user->name,
            'email' => $user->email,
            'phone' => $user->phone,
            'avatar_url' => $user->avatar_url,
            'company_id' => $user->company_id,
            'roles' => $user->getRoleNames(),
            'notification_preferences' => $user->notificationPreferences,
        ]);
    }

    public function updateMe(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => ['sometimes', 'string', 'max:120'],
            'phone' => ['sometimes', 'nullable', 'string', 'max:30'],
            'avatar_url' => ['sometimes', 'nullable', 'url', 'max:500'],
        ]);

        $user = $request->user();
        $user->update($data);

        return $this->me($request);
    }

    public function inviteStaff(Request $request, string $company): JsonResponse
    {
        $actor = $request->user();
        $companyModel = Company::query()->byIdentifier($company)->firstOrFail();

        if (! $actor->hasRole('super_admin') && ! ($actor->hasRole('company_admin') && (int) $actor->company_id === (int) $companyModel->id)) {
            throw new ProblemException('forbidden', 403, 'Anda tidak memiliki izin mengundang staf untuk perusahaan ini.', 'Forbidden');
        }

        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'unique:users,email'],
            'phone' => ['nullable', 'string', 'max:30'],
            'role' => ['required', 'in:agronomist,company_admin'],
            'password' => ['required', 'string', 'min:8'],
        ]);

        $staff = DB::transaction(function () use ($data, $companyModel): User {
            $user = User::query()->create([
                'company_id' => $companyModel->id,
                'name' => $data['name'],
                'email' => strtolower($data['email']),
                'phone' => $data['phone'] ?? null,
                'password' => $data['password'],
            ]);

            Role::query()->firstOrCreate(['name' => $data['role'], 'guard_name' => 'web']);
            $user->assignRole($data['role']);

            return $user;
        });

        $this->audit->log($actor, 'company.staff_invited', 'user', $staff->public_id, null, [
            'company_id' => $companyModel->public_id,
            'role' => $data['role'],
        ]);

        return response()->json([
            'id' => $staff->id,
            'public_id' => $staff->public_id,
            'name' => $staff->name,
            'email' => $staff->email,
            'company_id' => $staff->company_id,
            'roles' => $staff->getRoleNames(),
        ], 201);
    }

    private function tokenResponse(User $user, string $deviceName, Request $request, ?string $familyId = null): array
    {
        $rawRefresh = Str::random(64);
        $family = $familyId ?? (string) Str::uuid();

        RefreshToken::query()->create([
            'user_id' => $user->id,
            'token_hash' => hash('sha256', $rawRefresh),
            'family_id' => $family,
            'user_agent' => substr((string) $request->userAgent(), 0, 255),
            'ip' => $request->ip(),
            'expires_at' => now()->addDays(30),
        ]);

        return [
            'token_type' => 'Bearer',
            'access_token' => $user->createToken($deviceName, ['*'], now()->addMinutes(15))->plainTextToken,
            'expires_in' => 900,
            'refresh_token' => $rawRefresh,
            'user' => [
                'id' => $user->id,
                'public_id' => $user->public_id,
                'name' => $user->name,
                'email' => $user->email,
                'company_id' => $user->company_id,
                'roles' => $user->getRoleNames(),
            ],
        ];
    }
}
