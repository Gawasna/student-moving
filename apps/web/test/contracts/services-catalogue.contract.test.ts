import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  serviceIndexItems,
  workflowSteps,
  handleCategories,
  includedItems,
} from '../../src/routes/services/data/services.data';

/**
 * Feature Contract Test: Editorial Service Catalogue Data
 * Ownership: apps/web
 * Traceability: specs/designs/SPEC-DESIGN-SERVICE-v0.2.md
 */
describe('Frontend Feature: Service Catalogue Contract', () => {
  it('should maintain exactly 8 catalogue sections in the editorial index with sequential numbers (01-08)', () => {
    assert.strictEqual(serviceIndexItems.length, 8);
    const expectedCodes = ['01', '02', '03', '04', '05', '06', '07', '08'];
    assert.deepStrictEqual(
      serviceIndexItems.map((i) => i.num),
      expectedCodes
    );
  });

  it('should maintain 5 continuous sequential workflow steps with titles and descriptions', () => {
    assert.strictEqual(workflowSteps.length, 5);
    const stepNumbers = workflowSteps.map((s) => s.num);
    assert.deepStrictEqual(stepNumbers, ['01', '02', '03', '04', '05']);

    for (const step of workflowSteps) {
      assert.ok(step.title, 'Workflow step title must not be empty');
      assert.ok(step.desc, 'Workflow step description must not be empty');
    }
  });

  it('should categorize student belongings into 4 distinct groups with non-empty item examples', () => {
    assert.strictEqual(handleCategories.length, 4);
    for (const cat of handleCategories) {
      assert.ok(cat.title, 'Category title must be present');
      assert.ok(Array.isArray(cat.items) && cat.items.length > 0, 'Category items must not be empty');
    }
  });

  it('should clearly define 6 included standard service activities in scope', () => {
    assert.strictEqual(includedItems.length, 6);
    for (const item of includedItems) {
      assert.ok(item.title, 'Included item title must be present');
      assert.ok(item.desc, 'Included item description must be present');
    }
  });
});
