import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { claimApi, type ReviewFilters } from '../api/endpoints';
import type { Claim, ClaimType } from '../api/types';
import { nextProposal } from './nextProposal';

/** `proposals`: only among the venues' proposals (photos). */
export type NextFilters = ReviewFilters & { proposals?: boolean };

export function routeFor(claim: Pick<Claim, 'entityType' | 'entityId' | 'productId'>): string {
  switch (claim.entityType) {
    case 'PRODUCT_REVIEW':
      return `/products/${claim.productId ?? claim.entityId}`;
    case 'PRODUCT_IMAGE':
      return `/images/${claim.entityId}`;
    default:
      return `/flags?focus=${claim.entityId}`;
  }
}

/**
 * "Prendi il prossimo": the server hands each ADMIN a different element and
 * reserves it. When nothing is free the answer is an empty claim.
 */
export function useTakeNext() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [empty, setEmpty] = useState<ClaimType | null>(null);
  const mutation = useMutation({
    mutationFn: ({ type, filters }: { type: ClaimType; filters?: NextFilters }) =>
      type === 'PRODUCT_IMAGE' && filters?.proposals
        ? nextProposal()
        : claimApi.next(type, filters),
    onSuccess: ({ claim }, { type, filters }) => {
      void queryClient.invalidateQueries({ queryKey: ['summary'] });
      if (!claim) {
        setEmpty(type);
        return;
      }
      setEmpty(null);
      // The filter stays on from one photo to the next.
      navigate(routeFor(claim) + (filters?.proposals ? '?proposals=true' : ''));
    },
  });
  const take = useCallback(
    (type: ClaimType, filters?: NextFilters) => {
      setEmpty(null);
      mutation.mutate({ type, filters });
    },
    [mutation],
  );
  return { take, pending: mutation.isPending, error: mutation.error, empty };
}
