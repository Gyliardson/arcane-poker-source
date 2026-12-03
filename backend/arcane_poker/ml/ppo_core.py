"""Shared numerical update for the classic and strategic Maskable PPO trainers."""

import numpy as np
import torch
from torch import nn


def generalized_advantage(rewards, values, terminal, bootstrap, gamma, gae_lambda):
    advantages = np.zeros(len(rewards), dtype=np.float32)
    carry = 0.0
    for t in reversed(range(len(rewards))):
        continues = 1.0 - terminal[t]
        next_value = bootstrap if t == len(rewards) - 1 else values[t + 1]
        delta = rewards[t] + gamma * next_value * continues - values[t]
        carry = delta + gamma * gae_lambda * continues * carry
        advantages[t] = carry
    return advantages, advantages + values


def update_ppo(model, optimizer, config, device, observations, masks, actions, old_logp,
               advantages, returns, *, shuffle):
    model.train()
    tensors = tuple(torch.from_numpy(value).to(device) for value in
                    (observations, masks, actions, old_logp, advantages, returns))
    obs, mask, action, logp, adv, target = tensors
    adv = (adv - adv.mean()) / (adv.std() + 1e-8)
    indices = np.arange(len(observations))
    pg_losses, vf_losses, entropies = [], [], []
    for _ in range(config.ppo_epochs):
        shuffle(indices)
        for start in range(0, len(indices), config.minibatch_size):
            mb = indices[start:start + config.minibatch_size]
            _, new_logp, entropy, value = model.get_action_and_value(obs[mb], mask[mb], action=action[mb])
            ratio = torch.exp(new_logp - logp[mb])
            unclipped = -adv[mb] * ratio
            clipped = -adv[mb] * torch.clamp(ratio, 1.0 - config.clip_eps, 1.0 + config.clip_eps)
            pg_loss = torch.maximum(unclipped, clipped).mean()
            vf_loss = 0.5 * ((value - target[mb]) ** 2).mean()
            ent = entropy.mean()
            loss = pg_loss + config.value_coef * vf_loss - config.entropy_coef * ent
            optimizer.zero_grad()
            loss.backward()
            nn.utils.clip_grad_norm_(model.parameters(), config.max_grad_norm)
            optimizer.step()
            pg_losses.append(float(pg_loss.item()))
            vf_losses.append(float(vf_loss.item()))
            entropies.append(float(ent.item()))
    return {
        "pg_loss": float(np.mean(pg_losses)),
        "vf_loss": float(np.mean(vf_losses)),
        "entropy": float(np.mean(entropies)),
    }
