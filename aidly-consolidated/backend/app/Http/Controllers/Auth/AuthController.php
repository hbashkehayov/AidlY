<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\JwtService;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class AuthController extends Controller
{
    protected JwtService $jwtService;

    public function __construct(JwtService $jwtService)
    {
        $this->jwtService = $jwtService;
    }

    public function register(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'name' => 'required|string|max:255',
            'email' => 'required|string|email|max:255|unique:users',
            'password' => 'required|string|min:8|confirmed',
            'role' => 'sometimes|string|in:admin,agent,supervisor',
        ]);

        if ($validator->fails()) {
            return response()->json(['success' => false, 'errors' => $validator->errors()], 422);
        }

        $user = User::create([
            'name' => $request->name,
            'email' => $request->email,
            'password' => $request->password,
            'role' => $request->role ?? 'agent',
            'is_active' => true,
        ]);

        return response()->json([
            'success' => true,
            'message' => 'User registered successfully',
            'user' => $this->formatUser($user),
            'access_token' => $this->jwtService->generateToken($user, false),
            'refresh_token' => $this->jwtService->generateToken($user, true),
            'token_type' => 'Bearer',
            'expires_in' => config('jwt.ttl') * 60
        ], 201);
    }

    public function login(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'email' => 'required|string|email',
            'password' => 'required|string',
        ]);

        if ($validator->fails()) {
            return response()->json(['success' => false, 'errors' => $validator->errors()], 422);
        }

        $user = User::where('email', $request->email)->first();

        if (!$user || !Hash::check($request->password, $user->password)) {
            return response()->json(['success' => false, 'message' => 'Invalid credentials'], 401);
        }

        if (!$user->is_active) {
            return response()->json(['success' => false, 'message' => 'Account is deactivated'], 403);
        }

        $user->updateLastLogin($request->ip());

        return response()->json([
            'success' => true,
            'message' => 'Login successful',
            'user' => $this->formatUser($user),
            'access_token' => $this->jwtService->generateToken($user, false),
            'refresh_token' => $this->jwtService->generateToken($user, true),
            'token_type' => 'Bearer',
            'expires_in' => config('jwt.ttl') * 60
        ]);
    }

    public function logout(Request $request): JsonResponse
    {
        $token = $this->jwtService->extractTokenFromHeader($request->header('Authorization'));

        if ($token) {
            $decoded = $this->jwtService->validateToken($token);
            if ($decoded) {
                $this->jwtService->blacklistToken($decoded->jti, $decoded->exp);
            }
        }

        return response()->json(['success' => true, 'message' => 'Logged out successfully']);
    }

    public function refresh(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'refresh_token' => 'required|string',
        ]);

        if ($validator->fails()) {
            return response()->json(['success' => false, 'errors' => $validator->errors()], 422);
        }

        $tokens = $this->jwtService->refreshToken($request->refresh_token);

        if (!$tokens) {
            return response()->json(['success' => false, 'message' => 'Invalid refresh token'], 401);
        }

        return response()->json(['success' => true, ...$tokens]);
    }

    public function me(Request $request): JsonResponse
    {
        $authUser = $request->attributes->get('auth_user');
        $user = User::find($authUser['id']);

        if (!$user) {
            return response()->json(['success' => false, 'message' => 'User not found'], 404);
        }

        return response()->json(['success' => true, 'user' => $this->formatUser($user)]);
    }

    public function updateProfile(Request $request): JsonResponse
    {
        $authUser = $request->attributes->get('auth_user');
        $user = User::find($authUser['id']);

        $validator = Validator::make($request->all(), [
            'name' => 'sometimes|string|max:255',
            'avatar_url' => 'sometimes|nullable|url',
        ]);

        if ($validator->fails()) {
            return response()->json(['success' => false, 'errors' => $validator->errors()], 422);
        }

        $user->update($request->only(['name', 'avatar_url']));

        return response()->json([
            'success' => true,
            'message' => 'Profile updated',
            'user' => $this->formatUser($user)
        ]);
    }

    public function changePassword(Request $request): JsonResponse
    {
        $authUser = $request->attributes->get('auth_user');
        $user = User::find($authUser['id']);

        $validator = Validator::make($request->all(), [
            'current_password' => 'required|string',
            'new_password' => 'required|string|min:8|confirmed|different:current_password',
        ]);

        if ($validator->fails()) {
            return response()->json(['success' => false, 'errors' => $validator->errors()], 422);
        }

        if (!Hash::check($request->current_password, $user->password)) {
            return response()->json(['success' => false, 'message' => 'Current password is incorrect'], 400);
        }

        $user->update(['password' => $request->new_password]);

        return response()->json(['success' => true, 'message' => 'Password changed successfully']);
    }

    public function forgotPassword(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), ['email' => 'required|email']);

        if ($validator->fails()) {
            return response()->json(['success' => false, 'errors' => $validator->errors()], 422);
        }

        $user = User::where('email', $request->email)->first();

        // Always return success (security best practice)
        if ($user) {
            $token = Str::random(64);
            DB::table('password_reset_tokens')->updateOrInsert(
                ['email' => $user->email],
                ['token' => Hash::make($token), 'created_at' => now()]
            );
            // TODO: Send email with reset link
        }

        return response()->json([
            'success' => true,
            'message' => 'If the email exists, a password reset link has been sent.'
        ]);
    }

    public function resetPassword(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'token' => 'required|string',
            'email' => 'required|email',
            'password' => 'required|string|min:8|confirmed',
        ]);

        if ($validator->fails()) {
            return response()->json(['success' => false, 'errors' => $validator->errors()], 422);
        }

        $record = DB::table('password_reset_tokens')
            ->where('email', $request->email)
            ->first();

        if (!$record || !Hash::check($request->token, $record->token)) {
            return response()->json(['success' => false, 'message' => 'Invalid reset token'], 400);
        }

        if (now()->diffInMinutes($record->created_at) > 60) {
            return response()->json(['success' => false, 'message' => 'Reset token expired'], 400);
        }

        $user = User::where('email', $request->email)->first();
        if (!$user) {
            return response()->json(['success' => false, 'message' => 'User not found'], 404);
        }

        $user->update(['password' => $request->password]);
        DB::table('password_reset_tokens')->where('email', $request->email)->delete();

        return response()->json(['success' => true, 'message' => 'Password reset successfully']);
    }

    protected function formatUser(User $user): array
    {
        return [
            'id' => $user->id,
            'name' => $user->name,
            'email' => $user->email,
            'role' => $user->role,
            'avatar_url' => $user->avatar_url,
            'is_active' => $user->is_active,
            'two_factor_enabled' => $user->two_factor_enabled,
            'last_login_at' => $user->last_login_at,
            'created_at' => $user->created_at,
        ];
    }
}
