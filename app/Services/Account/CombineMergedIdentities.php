<?php

namespace App\Services\Account;

use App\Models\User;
use App\Services\Admin\AccessAudit;
use BWH\Auth\OAuth\Lifecycle\IdentityMerge;
use BWH\Auth\OAuth\Lifecycle\IdentityMergeHandler;
use Illuminate\Database\Eloquent\Model;

/**
 * Combines two accounts here whose identity-provider accounts were merged, by the same rules as
 * any other merge ({@see AccountMerge}). A merge those rules refuse (the former account is an
 * administrator, or both have a Google link) throws: nothing changes, and it is tried again until
 * somebody settles it.
 */
final readonly class CombineMergedIdentities implements IdentityMergeHandler
{
    public function __construct(private AccountMerge $accounts) {}

    public function merge(Model $former, Model $kept, IdentityMerge $merge): void
    {
        assert($former instanceof User && $kept instanceof User);
        // The provider ended this sign-in, so it is dropped rather than refused as a second one.
        // This runs in the package's transaction: a refusal below puts it back.
        $former->forceFill(['oauth_provider' => null, 'oauth_subject' => null])->save();
        $this->accounts->merge($kept, $former, AccessAudit::METHOD_IDENTITY_PROVIDER, null);
    }
}
