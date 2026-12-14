<?php

namespace App\Http\Controllers\Api;

use App\Services\Auth\AppShellAccess;
use App\Services\Auth\KdtUser;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AppShellAccessController
{
    public function __invoke(Request $request): JsonResponse
    {
        /** @var KdtUser $user */
        $user = $request->attributes->get('kdtUser');

        if (! AppShellAccess::allows($user->employeeNumber)) {
            return response()->json([
                'message' => 'No access',
            ], 403);
        }

        return response()->json([
            'data' => ['allowed' => true],
        ]);
    }
}
