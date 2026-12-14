<?php

namespace App\Http\Controllers\Api;

use App\Services\Reports\ManhourReportQuery;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ManhourReportController
{
    public function __invoke(Request $request, ManhourReportQuery $query): JsonResponse
    {
        $month = (string) $request->query('month', '');
        if (! preg_match('/^\d{4}-(0[1-9]|1[0-2])$/', $month)) {
            return response()->json([
                'message' => 'Choose a valid month.',
            ], 422);
        }

        return response()->json([
            'data' => $query->forMonth($month),
        ]);
    }
}
