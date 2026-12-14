<?php

namespace App\Http\Controllers\Api;

use App\Services\Auth\KdtUser;
use App\Services\Reports\ManhourReportAccess;
use App\Services\Reports\ManhourReportQuery;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ManhourReportController
{
    public function __invoke(
        Request $request,
        ManhourReportQuery $query,
        ManhourReportAccess $access,
    ): JsonResponse {
        /** @var KdtUser $user */
        $user = $request->attributes->get('kdtUser');
        $grants = $access->grants($user);
        if (! $grants['canView']) {
            return response()->json([
                'message' => 'No access in Manhour Category Report',
            ], 403);
        }

        $month = (string) $request->query('month', '');
        if (! preg_match('/^\d{4}-(0[1-9]|1[0-2])$/', $month)) {
            return response()->json([
                'message' => 'Choose a valid month.',
            ], 422);
        }

        $allGroups = $grants['allGroups'];

        return response()->json([
            'data' => $query->forMonth(
                $month,
                $allGroups,
                $allGroups ? [] : $access->assignedGroups($user),
            ),
        ]);
    }
}
