<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Refuses requests that change something unless their body is JSON.
 *
 * Browsers let any website send a plain form here, but ask us first (CORS preflight) before sending JSON.
 */
final class RequireJson
{
    /** @param Closure(Request): Response $next */
    public function handle(Request $request, Closure $next): Response
    {
        // Not isJson(): it also accepts "text/plain; x=/json", which needs no preflight.
        if (! $request->isMethodSafe() && $request->getContentTypeFormat() !== 'json') {
            abort(415, 'Send the request body as application/json.');
        }

        return $next($request);
    }
}
