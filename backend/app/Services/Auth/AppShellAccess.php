<?php

namespace App\Services\Auth;

/**
 * The new Web JMR home page and reports list are limited to the two
 * people building this app: Joshua Mari Coquia and Collene Keith Medrano.
 */
class AppShellAccess
{
    public const ALLOWED_EMPLOYEE_NUMBERS = [464, 487];

    public static function allows(int $employeeNumber): bool
    {
        return in_array($employeeNumber, self::ALLOWED_EMPLOYEE_NUMBERS, true);
    }
}
