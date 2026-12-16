import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { claimApi, type ReviewFilters } from '../api/endpoints';
import type { Claim, ClaimType } from '../api/types';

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
    mutationFn: ({ type, filters }: { type: ClaimType; filters?: ReviewFilters }) =>
      claimApi.next(type, filters),
    onSuccess: ({ claim }, { type }) => {
      void queryClient.invalidateQueries({ queryKey: ['summary'] });
      if (!claim) {
        setEmpty(type);
        return;
      }
      setEmpty(null);
      navigate(routeFor(claim));
    },
  });
  const take = useCallback(
    (type: ClaimType, filters?: ReviewFilters) => {
      setEmpty(null);
      mutation.mutate({ type, filters });
    },
    [mutation],
  );
  return { take, pending: mutation.isPending, error: mutation.error, empty };
}
